import { HttpError, json, type Env } from "./env"

/**
 * The client reporter (the owner-only "report a problem" button in client apps
 * and sites). Its API runs on AWS (client-reporter/backend); this Worker only
 * passes requests through:
 *
 * - /api/reporter/v1/... is public: the apps and sites call it with their
 *   x-reporter-key. Only the three client routes are let through, never
 *   /v1/admin/*. Recordings don't pass through here: they upload straight to S3.
 * - /api/admin/reports... is the admin inbox (behind Cloudflare Access like the
 *   rest of /api/admin), sent on with REPORTER_ADMIN_KEY.
 */

const PUBLIC_PREFIX = "/api/reporter"
const MAX_BODY_BYTES = 64 * 1024
const UPSTREAM_TIMEOUT_MS = 15_000
/** Report ids from the reporter API (ULID-like); kept loose so a format change there doesn't break this. */
const ID = "[A-Za-z0-9_-]{1,64}"

const PUBLIC_ROUTES: Array<{ method: "GET" | "POST"; pattern: RegExp }> = [
  { method: "GET", pattern: /^\/v1\/health$/ },
  { method: "POST", pattern: /^\/v1\/reports$/ },
  { method: "POST", pattern: new RegExp(`^/v1/reports/${ID}/submit$`) },
]

const CORS_HEADERS: Record<string, string> = {
  "access-control-allow-origin": "*",
}

const PREFLIGHT_HEADERS: Record<string, string> = {
  ...CORS_HEADERS,
  "access-control-allow-methods": "POST, GET, OPTIONS",
  "access-control-allow-headers": "content-type, x-reporter-key",
  "access-control-max-age": "86400",
}

export function isReporterPath(pathname: string): boolean {
  return pathname === PUBLIC_PREFIX || pathname.startsWith(`${PUBLIC_PREFIX}/`)
}

function reporterBase(env: Env): string | null {
  const base = (env.REPORTER_API_URL ?? "").trim().replace(/\/+$/, "")
  return base || null
}

function withCors(response: Response): Response {
  const headers = new Headers(response.headers)
  for (const [k, v] of Object.entries(CORS_HEADERS)) headers.set(k, v)
  return new Response(response.body, { status: response.status, headers })
}

/** Reads a request body, refusing it once it passes MAX_BODY_BYTES (Content-Length can be missing). */
async function readCapped(request: Request): Promise<ArrayBuffer | null> {
  const declared = Number(request.headers.get("content-length") ?? "0")
  if (declared > MAX_BODY_BYTES) throw new HttpError(413, "That report is too large.")
  if (!request.body) return null
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > MAX_BODY_BYTES) {
      await reader.cancel()
      throw new HttpError(413, "That report is too large.")
    }
    chunks.push(value)
  }
  const buffer = new ArrayBuffer(total)
  const out = new Uint8Array(buffer)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.byteLength
  }
  return buffer
}

/** Passes the reporter API's answer on as JSON; anything that isn't JSON becomes a plain error. */
async function relay(upstream: Response, adminRoute: boolean): Promise<Response> {
  const text = await upstream.text()
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    body = null
  }
  // A wrong admin key would otherwise read as "you're signed out" in the admin.
  if (adminRoute && upstream.status === 401) {
    return json({ error: "The reporting service refused the admin key. Check the REPORTER_ADMIN_KEY secret." }, 502)
  }
  if (body && typeof body === "object") return json(body, upstream.status)
  return json({ error: `The reporting service answered ${upstream.status}.` }, upstream.ok ? 502 : upstream.status)
}

async function callUpstream(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) })
  } catch (err) {
    console.error("reporter upstream failed", err)
    throw new HttpError(502, "Couldn't reach the reporting service. Please try again.")
  }
}

// ---------------------------------------------------------------- Public (client apps and sites)

/** /api/reporter/*: no sign-in, any origin; the reporter API checks each client's key. */
export async function handleReporterPublic(request: Request, env: Env, url: URL): Promise<Response> {
  const path = url.pathname.slice(PUBLIC_PREFIX.length).replace(/\/+$/, "")
  const route = PUBLIC_ROUTES.find((r) => r.pattern.test(path))

  if (request.method === "OPTIONS") {
    return route ? new Response(null, { status: 204, headers: PREFLIGHT_HEADERS }) : withCors(json({ error: "Not found." }, 404))
  }
  if (!route) return withCors(json({ error: "Not found." }, 404))
  if (request.method !== route.method) return withCors(json({ error: "Method not allowed." }, 405))

  const base = reporterBase(env)
  if (!base) return withCors(json({ error: "Reporting isn't switched on yet." }, 503))

  try {
    const headers = new Headers()
    const contentType = request.headers.get("content-type")
    const key = request.headers.get("x-reporter-key")
    if (contentType) headers.set("content-type", contentType.slice(0, 200))
    if (key) headers.set("x-reporter-key", key.slice(0, 500))

    const init: RequestInit = { method: route.method, headers }
    if (route.method === "POST") {
      const body = await readCapped(request)
      if (body) init.body = body
    }
    return withCors(await relay(await callUpstream(`${base}${path}`, init), false))
  } catch (err) {
    if (err instanceof HttpError) return withCors(json({ error: err.message }, err.status))
    console.error(err)
    return withCors(json({ error: "Something went wrong. Please try again." }, 500))
  }
}

// ---------------------------------------------------------------- Admin inbox

const ADMIN_LIST = "/api/admin/reports"
const ADMIN_ONE = new RegExp(`^/api/admin/reports/(${ID})$`)

export function reportsConfigured(env: Env): boolean {
  return Boolean(reporterBase(env) && env.REPORTER_ADMIN_KEY)
}

/**
 * /api/admin/reports routes, already behind the admin's Access sign-in and
 * the same-origin check in handleApi. Returns null for paths it doesn't own.
 */
export async function handleReportsAdmin(
  request: Request,
  env: Env,
  url: URL,
  path: string,
  readJson: (request: Request) => Promise<Record<string, unknown>>,
): Promise<Response | null> {
  const method = request.method
  const one = ADMIN_ONE.exec(path)
  if (path !== ADMIN_LIST && !one) return null

  const base = reporterBase(env)
  if (!base || !env.REPORTER_ADMIN_KEY) {
    if (path === ADMIN_LIST && method === "GET") return json({ configured: false, reports: [] })
    throw new HttpError(503, "Reports aren't set up yet. Set REPORTER_API_URL and the REPORTER_ADMIN_KEY secret.")
  }
  const headers = { "x-admin-key": env.REPORTER_ADMIN_KEY }

  if (path === ADMIN_LIST) {
    if (method !== "GET") throw new HttpError(405, "Method not allowed.")
    const query = new URLSearchParams()
    for (const name of ["client", "status"]) {
      const value = url.searchParams.get(name)?.trim()
      if (value) query.set(name, value.slice(0, 80))
    }
    const qs = query.toString() ? `?${query.toString()}` : ""
    return relay(await callUpstream(`${base}/v1/admin/reports${qs}`, { headers }), true)
  }

  const target = `${base}/v1/admin/reports/${encodeURIComponent(one?.[1] ?? "")}`
  if (method === "GET") return relay(await callUpstream(target, { headers }), true)
  if (method === "DELETE") return relay(await callUpstream(target, { method: "DELETE", headers }), true)
  if (method === "PATCH") {
    const body = await readJson(request)
    const change: { status?: string; note?: string } = {}
    if (typeof body.status === "string") change.status = body.status
    if (typeof body.note === "string") change.note = body.note.slice(0, 2000)
    if (change.status === undefined && change.note === undefined) throw new HttpError(400, "Nothing to change.")
    return relay(
      await callUpstream(target, {
        method: "PATCH",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify(change),
      }),
      true,
    )
  }
  throw new HttpError(405, "Method not allowed.")
}
