import { HttpError, json, type Env } from "./env"

/**
 * The client reporter (the owner-only "report a problem" button in client apps
 * and sites). Its API runs on Megulo's own server (client-reporter/server),
 * reached through a Cloudflare Tunnel; this Worker is the only way in:
 *
 * - /api/reporter/v1/... is public: the apps and sites call it with their
 *   x-reporter-key. Only the client routes are let through, never /v1/admin/*.
 *   Recordings stream through here to the server (up to MAX_RECORDING_BYTES).
 * - /api/admin/reports... is the admin inbox (behind Cloudflare Access like the
 *   rest of /api/admin), sent on with REPORTER_ADMIN_KEY.
 *
 * Every call to the server carries REPORTER_PROXY_SECRET; the server refuses
 * anything without it, so its tunnel address is useless on its own.
 */

const PUBLIC_PREFIX = "/api/reporter"
const MAX_BODY_BYTES = 64 * 1024
/** Matches MAX_VIDEO_BYTES in client-reporter/server; under the Worker's 100 MB request limit. */
const MAX_RECORDING_BYTES = 95 * 1024 * 1024
const UPSTREAM_TIMEOUT_MS = 15_000
/** The only recording types the reporter accepts (client-reporter/server core.ts VIDEO_TYPES). */
const VIDEO_TYPES = new Set(["video/mp4", "video/webm", "video/quicktime"])
/** A slow phone connection sending a large recording. */
const UPLOAD_TIMEOUT_MS = 10 * 60_000
const OFFLINE_MESSAGE = "The report inbox is offline right now. Your report is still here, so please try Send again in a few minutes."
const ADMIN_OFFLINE_MESSAGE = "Your server isn't answering, so reports can't load right now. Check that client-reporter and its tunnel are running."
/** Report ids from the reporter API (ULID-like); kept loose so a format change there doesn't break this. */
const ID = "[A-Za-z0-9_-]{1,64}"

const UPLOAD_ROUTE = new RegExp(`^/v1/reports/${ID}/recording$`)

const PUBLIC_ROUTES: Array<{ method: "GET" | "POST" | "PUT"; pattern: RegExp }> = [
  { method: "GET", pattern: /^\/v1\/health$/ },
  { method: "POST", pattern: /^\/v1\/reports$/ },
  { method: "PUT", pattern: UPLOAD_ROUTE },
  { method: "POST", pattern: new RegExp(`^/v1/reports/${ID}/submit$`) },
]

const CORS_HEADERS: Record<string, string> = {
  "access-control-allow-origin": "*",
}

const PREFLIGHT_HEADERS: Record<string, string> = {
  ...CORS_HEADERS,
  "access-control-allow-methods": "POST, PUT, GET, OPTIONS",
  "access-control-allow-headers": "content-type, x-reporter-key",
  "access-control-max-age": "86400",
}

export function isReporterPath(pathname: string): boolean {
  return pathname === PUBLIC_PREFIX || pathname.startsWith(`${PUBLIC_PREFIX}/`)
}

function reporterBase(env: Env): string | null {
  const base = (env.REPORTER_API_URL ?? "").trim().replace(/\/+$/, "")
  return base && env.REPORTER_PROXY_SECRET ? base : null
}

/**
 * The rate-limit key for a sender: the address itself for IPv4, and the /64 network for IPv6, because one
 * IPv6 connection usually controls a whole /64 and could otherwise rotate addresses past the limit.
 */
export function limitKey(ip: string | null): string {
  if (!ip) return "unknown"
  if (!ip.includes(":")) return ip
  // Expand "::" so every spelling of the same network gives the same key.
  const [left, right = ""] = ip.toLowerCase().split("::")
  const head = left ? left.split(":") : []
  const tail = ip.includes("::") && right ? right.split(":") : []
  const full = ip.includes("::") ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill("0"), ...tail] : head
  return `${full.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":")}::/64`
}

/** Headers every call to the server carries. */
function upstreamHeaders(env: Env): Headers {
  // The sender's IP address isn't passed on: the server keeps none.
  const headers = new Headers()
  headers.set("x-reporter-proxy", env.REPORTER_PROXY_SECRET ?? "")
  return headers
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

/** The admin screen hides the sender's IP address on purpose, so it isn't sent to the browser at all. */
function withoutIp(body: unknown): unknown {
  const strip = (r: unknown) => {
    const ctx = (r as { context?: Record<string, unknown> } | null)?.context
    if (ctx && typeof ctx === "object") delete ctx.ip
  }
  const b = body as { report?: unknown; reports?: unknown[] } | null
  if (b && typeof b === "object") {
    if (b.report) strip(b.report)
    if (Array.isArray(b.reports)) b.reports.forEach(strip)
  }
  return body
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
  if (body && typeof body === "object") return json(adminRoute ? withoutIp(body) : body, upstream.status)
  return json({ error: `The reporting service answered ${upstream.status}.` }, upstream.ok ? 502 : upstream.status)
}

async function callUpstream(url: string, init: RequestInit, timeoutMs = UPSTREAM_TIMEOUT_MS, offline = OFFLINE_MESSAGE): Promise<Response> {
  let res: Response
  try {
    // Never follow a redirect: the admin key and proxy secret must only reach the reporter server.
    res = await fetch(url, { ...init, redirect: "manual", signal: AbortSignal.timeout(timeoutMs) })
  } catch (err) {
    console.error("reporter upstream failed", err)
    throw new HttpError(503, offline)
  }
  if (res.status >= 300 && res.status < 400) {
    console.error("reporter upstream redirected", res.status)
    throw new HttpError(502, "The reporting service answered oddly.")
  }
  // Cloudflare answers 502/503/530 itself when the server or its tunnel is down.
  if ([502, 503, 504, 530].includes(res.status) && !(res.headers.get("content-type") ?? "").includes("application/json")) {
    throw new HttpError(503, offline)
  }
  return res
}

/** Streams a recording to the server with its exact length, so the server can check it. */
async function forwardUpload(request: Request, env: Env, base: string, path: string, url: URL): Promise<Response> {
  const length = Number(request.headers.get("content-length") ?? "")
  if (!Number.isInteger(length) || length <= 0) throw new HttpError(411, "The upload needs a Content-Length.")
  if (length > MAX_RECORDING_BYTES) throw new HttpError(413, "The recording is too large.")
  if (!request.body) throw new HttpError(400, "The upload is empty.")
  const contentType = (request.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase()
  if (!VIDEO_TYPES.has(contentType)) throw new HttpError(415, "The recording must be MP4, WebM or MOV.")
  const token = url.searchParams.get("t") ?? ""
  const m = /^(\d{9,12})\.[0-9a-f]{64}$/.exec(token)
  // The server's links last 15 minutes: an expired or far-future time is junk, so it never reaches the server.
  const exp = m ? Number(m[1]) * 1000 : 0
  if (!m || exp < Date.now() || exp > Date.now() + 16 * 60_000) {
    throw new HttpError(403, "This upload link isn't valid. Please send the report again.")
  }
  // Uploads from everyone together share one ceiling of 20 a minute. Checked only now, after the size, type and
  // link checks, so junk requests can't use it up and block real recordings.
  if (env.REPORTER_UPLOAD_TOTAL && !(await env.REPORTER_UPLOAD_TOTAL.limit({ key: "all" })).success) {
    throw new HttpError(429, "Too many tries. Please wait a minute and send again.")
  }
  const headers = upstreamHeaders(env)
  headers.set("content-type", contentType)
  headers.set("content-length", String(length))
  const fixed = new FixedLengthStream(length)
  void request.body.pipeTo(fixed.writable).catch(() => {})
  const target = `${base}${path}?t=${encodeURIComponent(token)}`
  return relay(await callUpstream(target, { method: "PUT", headers, body: fixed.readable }, UPLOAD_TIMEOUT_MS), false)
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

  // Per address, before anything reaches the server: 20 calls a minute, and 4 recording uploads (the shared
  // upload ceiling is in forwardUpload, after the upload's own checks).
  const who = limitKey(request.headers.get("cf-connecting-ip"))
  const limiter = route.method === "PUT" ? env.REPORTER_UPLOAD_LIMIT : env.REPORTER_LIMIT
  if (limiter && !(await limiter.limit({ key: who })).success) {
    return withCors(json({ error: "Too many tries. Please wait a minute and send again." }, 429))
  }

  const base = reporterBase(env)
  if (!base) return withCors(json({ error: "Reporting isn't switched on yet." }, 503))

  try {
    if (route.method === "PUT") return withCors(await forwardUpload(request, env, base, path, url))
    const headers = upstreamHeaders(env)
    const contentType = request.headers.get("content-type")
    const key = request.headers.get("x-reporter-key")
    if (contentType) headers.set("content-type", contentType.slice(0, 200))
    if (key) headers.set("x-reporter-key", key.slice(0, 500))

    const init: RequestInit = { method: route.method, headers }
    // Client routes only; the upload above is the one PUT.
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
const ADMIN_RECORDING = new RegExp(`^/api/admin/reports/(${ID})/recording$`)

export function reportsConfigured(env: Env): boolean {
  return Boolean(reporterBase(env) && env.REPORTER_ADMIN_KEY)
}

/** The recording for the admin's video player: streamed from the server, Range requests passed on. */
async function streamRecording(request: Request, env: Env, base: string, id: string): Promise<Response> {
  const headers = upstreamHeaders(env)
  headers.set("x-admin-key", env.REPORTER_ADMIN_KEY ?? "")
  const range = request.headers.get("range")
  if (range) headers.set("range", range.slice(0, 100))
  const upstream = await callUpstream(`${base}/v1/admin/reports/${encodeURIComponent(id)}/recording`, { method: request.method, headers }, UPLOAD_TIMEOUT_MS, ADMIN_OFFLINE_MESSAGE)
  if (upstream.status === 401) return json({ error: "The reporting service refused the admin key. Check the REPORTER_ADMIN_KEY secret." }, 502)
  if (!upstream.ok && upstream.status !== 206) return relay(upstream, true)
  // Recordings come from outside: only known video types play inline, and nothing can run as a page here.
  const out = new Headers({
    "cache-control": "private, no-store",
    "x-content-type-options": "nosniff",
    "content-security-policy": "sandbox; default-src 'none'",
  })
  const type = (upstream.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase()
  if (VIDEO_TYPES.has(type)) {
    out.set("content-type", type)
    out.set("content-disposition", `inline; filename="recording-${id.replace(/[^A-Za-z0-9_-]/g, "")}"`)
  } else {
    out.set("content-type", "application/octet-stream")
    out.set("content-disposition", "attachment")
  }
  for (const name of ["content-length", "content-range", "accept-ranges"]) {
    const value = upstream.headers.get(name)
    if (value) out.set(name, value)
  }
  return new Response(upstream.body, { status: upstream.status, headers: out })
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
  const recording = ADMIN_RECORDING.exec(path)
  if (path !== ADMIN_LIST && !one && !recording) return null

  const base = reporterBase(env)
  if (!base || !env.REPORTER_ADMIN_KEY) {
    if (path === ADMIN_LIST && method === "GET") return json({ configured: false, reports: [] })
    throw new HttpError(503, "Reports aren't set up yet. Set REPORTER_API_URL and the REPORTER_ADMIN_KEY and REPORTER_PROXY_SECRET secrets.")
  }
  if (recording) {
    if (method !== "GET" && method !== "HEAD") throw new HttpError(405, "Method not allowed.")
    return streamRecording(request, env, base, recording[1] ?? "")
  }
  const headers: Record<string, string> = {
    "x-admin-key": env.REPORTER_ADMIN_KEY,
    "x-reporter-proxy": env.REPORTER_PROXY_SECRET ?? "",
  }

  if (path === ADMIN_LIST) {
    if (method !== "GET") throw new HttpError(405, "Method not allowed.")
    const query = new URLSearchParams()
    for (const name of ["client", "status"]) {
      const value = url.searchParams.get(name)?.trim()
      if (value) query.set(name, value.slice(0, 80))
    }
    const qs = query.toString() ? `?${query.toString()}` : ""
    return relay(await callUpstream(`${base}/v1/admin/reports${qs}`, { headers }, UPSTREAM_TIMEOUT_MS, ADMIN_OFFLINE_MESSAGE), true)
  }

  const id = one?.[1] ?? ""
  const target = `${base}/v1/admin/reports/${encodeURIComponent(id)}`
  if (method === "GET") {
    const upstream = await callUpstream(target, { headers }, UPSTREAM_TIMEOUT_MS, ADMIN_OFFLINE_MESSAGE)
    if (!upstream.ok) return relay(upstream, true)
    // The video player loads the recording through this Worker, behind the admin's Access sign-in.
    const body = (await upstream.json().catch(() => null)) as { report?: unknown; hasRecording?: boolean } | null
    if (!body || typeof body !== "object") return json({ error: "The reporting service answered oddly." }, 502)
    const { hasRecording, ...rest } = body
    return json(withoutIp({ ...rest, videoUrl: hasRecording ? `/api/admin/reports/${encodeURIComponent(id)}/recording` : undefined }))
  }
  if (method === "DELETE") return relay(await callUpstream(target, { method: "DELETE", headers }, UPSTREAM_TIMEOUT_MS, ADMIN_OFFLINE_MESSAGE), true)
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
      }, UPSTREAM_TIMEOUT_MS, ADMIN_OFFLINE_MESSAGE),
      true,
    )
  }
  throw new HttpError(405, "Method not allowed.")
}
