import { authorize, verifyAgentToken, verifyPulseToken } from "./access"
import { buildQueue, claimItem, clearClaim, loadClaims, reportItem } from "./agent"
import { listClients } from "./clients"
import { getCosts } from "./costs"
import { HttpError, json, type Env } from "./env"
import { getGaps, putInventory, setGapState } from "./gaps"
import {
  addItem,
  createOnboarding,
  deleteItem,
  deleteOnboarding,
  getOnboarding,
  listOnboarding,
  looksSecret,
  updateItem,
  updateOnboarding,
} from "./onboarding"
import type { PulseStore } from "./pulse/store"
import { findSecrets } from "../src/data/secrets"
import { loadPricing, pendingRetirements, savePricing, sweepRetired } from "./pricing"
import { createPromoCode, deactivatePromoCode, listPromoCodes } from "./promo"
import { handleReporterPublic, handleReportsAdmin, isReporterPath, reportsConfigured } from "./reporter"
import { isTestKey } from "./stripe"
import bundledPricing from "../src/data/pricing.json"
import type { PricingData } from "../src/data/pricing-types"

export { PulseStore } from "./pulse/store"

/**
 * meguloabebe.com: serves the static Next.js export from ./out, and runs the
 * admin (/admin and /api/admin/*) for the one account Cloudflare Access lets in.
 * /api/reporter/* is the one public API: client apps and sites send reports
 * through it (worker/reporter.ts).
 * Only paths listed in wrangler.jsonc's run_worker_first reach this code first;
 * every other request is served straight from the static assets.
 */

const DENIED_PAGE = `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex">
<title>Sign in required</title>
<body style="font-family:system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 1.5rem;line-height:1.5">
<h1>Sign in required</h1>
<p>This page is only for the site owner. Open it at <a href="https://meguloabebe.com/admin">meguloabebe.com/admin</a> to sign in.</p>
</body>`

async function readJson(request: Request): Promise<Record<string, unknown>> {
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) {
    throw new HttpError(415, "Send JSON.")
  }
  try {
    const body = (await request.json()) as unknown
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {}
  } catch {
    throw new HttpError(400, "That wasn't valid JSON.")
  }
}

/** Blocks cross-site form posts: changes must come from the admin page itself. */
function checkOrigin(request: Request, url: URL): void {
  const origin = request.headers.get("origin")
  if (origin && origin !== url.origin) throw new HttpError(403, "Requests must come from the admin page.")
}

// ---------------------------------------------------------------- Pulse

const SECRET_REFUSAL =
  "That looks like it contains a password or key. Keep those on your own computer; Pulse only needs to know that access was given."

function pulseBoard(env: Env): DurableObjectStub<PulseStore> {
  return env.PULSE.get(env.PULSE.idFromName("board"))
}

/** The `pulse` command's arguments, as sent by tools/pulse/pulse.mjs. */
function cliArgs(body: Record<string, unknown>): { pos: string[]; flags: Record<string, string | boolean>; agent: string } {
  const pos = Array.isArray(body.pos) ? body.pos : []
  if (pos.length > 20 || !pos.every((p): p is string => typeof p === "string" && p.length <= 4000)) {
    throw new HttpError(400, "Bad arguments.")
  }
  const flags: Record<string, string | boolean> = {}
  const rawFlags = body.flags && typeof body.flags === "object" ? (body.flags as Record<string, unknown>) : {}
  for (const [key, value] of Object.entries(rawFlags).slice(0, 30)) {
    if (typeof value === "boolean" || (typeof value === "string" && value.length <= 4000)) flags[key] = value
  }
  const agent = typeof body.agent === "string" ? body.agent.slice(0, 60) : ""
  return { pos, flags, agent }
}

/** Routes the `pulse` command can reach, with the admin's sign-in or the Pulse service token. */
async function handlePulseTerminal(request: Request, env: Env, path: string): Promise<Response | null> {
  if (request.method !== "POST") return null
  if (path === "/api/admin/pulse/cli") {
    const { pos, flags, agent } = cliArgs(await readJson(request))
    const typed = [...pos, ...Object.values(flags).filter((v): v is string => typeof v === "string"), agent]
    if (typed.some(looksSecret)) return json({ output: `pulse: ${SECRET_REFUSAL}`, code: 2 })
    return json(await pulseBoard(env).command(pos, flags, agent))
  }
  if (path === "/api/admin/pulse/import") {
    const body = await readJson(request)
    if (!body.data || typeof body.data !== "object") throw new HttpError(400, "Send the board as data.")
    const hits = findSecrets(body.data)
    if (hits.length) {
      const list = hits.slice(0, 5).map((h) => `${h.where}, ${h.kind}`).join("; ")
      const more = hits.length > 5 ? `; and ${hits.length - 5} more` : ""
      throw new HttpError(400, `${SECRET_REFUSAL} Found in ${hits.length} ${hits.length === 1 ? "place" : "places"}: ${list}${more}.`)
    }
    const result = await pulseBoard(env).import(body.data, body.replace === true)
    if (!("result" in result)) throw new HttpError(409, result.error)
    return json(result.result)
  }
  return null
}

async function handlePulse(request: Request, env: Env, path: string): Promise<Response | null> {
  const method = request.method
  if (path === "/api/admin/pulse" && method === "GET") return json(await pulseBoard(env).read())
  if (path === "/api/admin/pulse/version" && method === "GET") return json({ version: await pulseBoard(env).version() })
  if (path === "/api/admin/pulse/action" && method === "POST") {
    const body = await readJson(request)
    const fields = [body.title, body.details, body.note].filter((v): v is string => typeof v === "string")
    if (fields.some(looksSecret)) throw new HttpError(400, SECRET_REFUSAL)
    const result = await pulseBoard(env).action(typeof body.action === "string" ? body.action : "", body)
    if (!("result" in result)) throw new HttpError(400, result.error)
    return json({ result: result.result })
  }
  return handlePulseTerminal(request, env, path)
}

// ---------------------------------------------------------------- PR agent

/** Routes the PR agent's service token can reach (and the admin, for checking). */
async function handleAgentTerminal(request: Request, env: Env, path: string): Promise<Response | null> {
  if (path === "/api/admin/agent/queue" && request.method === "GET") {
    return json({ ...(await buildQueue(env)), claims: await loadClaims(env) })
  }
  if (path === "/api/admin/agent/claim" && request.method === "POST") return json({ claim: await claimItem(env, await readJson(request)) })
  if (path === "/api/admin/agent/report" && request.method === "POST") return json({ claim: await reportItem(env, await readJson(request)) })
  return null
}

async function handleApi(request: Request, env: Env, url: URL, email: string): Promise<Response> {
  const path = url.pathname.replace(/\/+$/, "")
  const method = request.method
  if (method !== "GET") checkOrigin(request, url)

  if (path === "/api/admin/me" && method === "GET") {
    return json({
      email,
      stripeConnected: Boolean(env.STRIPE_SECRET_KEY),
      stripeTestMode: isTestKey(env),
      githubConnected: Boolean(env.GITHUB_TOKEN),
      reportsConfigured: reportsConfigured(env),
      pendingRetirements: await pendingRetirements(env),
    })
  }

  if (path === "/api/admin/promo-codes") {
    if (method === "GET") return json({ codes: await listPromoCodes(env) })
    if (method === "POST") return json({ code: await createPromoCode(env, await readJson(request)) }, 201)
  }

  const deactivate = /^\/api\/admin\/promo-codes\/([^/]+)\/deactivate$/.exec(path)
  if (deactivate?.[1] && method === "POST") {
    return json({ code: await deactivatePromoCode(env, decodeURIComponent(deactivate[1])) })
  }

  if (path === "/api/admin/clients" && method === "GET") {
    // The deployed pricing is enough to match subscriptions to plans.
    return json({ clients: await listClients(env, bundledPricing as PricingData) })
  }

  if (path === "/api/admin/costs" && method === "GET") {
    return json(await getCosts(env, url.searchParams.get("refresh") === "1"))
  }

  if (path === "/api/admin/gaps" && method === "GET") return json(await getGaps(env))
  if (path === "/api/admin/gaps/inventory" && method === "PUT") {
    const result = await putInventory(env, await request.text())
    if ("error" in result) throw new HttpError(400, result.error)
    return json(result)
  }
  if (path === "/api/admin/gaps/state" && method === "POST") {
    const result = await setGapState(env, await readJson(request))
    if ("error" in result) throw new HttpError(400, result.error)
    return json(result)
  }

  if (path === "/api/admin/reports" || path.startsWith("/api/admin/reports/")) {
    const response = await handleReportsAdmin(request, env, url, path, readJson)
    if (response) return response
  }

  if (path === "/api/admin/pulse" || path.startsWith("/api/admin/pulse/")) {
    const response = await handlePulse(request, env, path)
    if (response) return response
  }

  if (path === "/api/admin/agent/claims" && method === "GET") return json({ claims: await loadClaims(env) })
  if (path === "/api/admin/agent/clear" && method === "POST") return json({ claims: await clearClaim(env, await readJson(request)) })
  if (path.startsWith("/api/admin/agent/")) {
    const response = await handleAgentTerminal(request, env, path)
    if (response) return response
  }

  if (path === "/api/admin/onboarding") {
    if (method === "GET") return json({ clients: await listOnboarding(env) })
    if (method === "POST") return json({ client: await createOnboarding(env, await readJson(request)) }, 201)
  }

  const onboardingItem = /^\/api\/admin\/onboarding\/([^/]+)\/items(?:\/([^/]+))?$/.exec(path)
  if (onboardingItem?.[1]) {
    const id = decodeURIComponent(onboardingItem[1])
    const itemId = onboardingItem[2] ? decodeURIComponent(onboardingItem[2]) : null
    if (!itemId && method === "POST") return json({ client: await addItem(env, id, await readJson(request)) }, 201)
    if (itemId && method === "PATCH") return json({ client: await updateItem(env, id, itemId, await readJson(request)) })
    if (itemId && method === "DELETE") return json({ client: await deleteItem(env, id, itemId) })
  }

  const onboardingClient = /^\/api\/admin\/onboarding\/([^/]+)$/.exec(path)
  if (onboardingClient?.[1]) {
    const id = decodeURIComponent(onboardingClient[1])
    if (method === "GET") return json({ client: await getOnboarding(env, id) })
    if (method === "PATCH") return json({ client: await updateOnboarding(env, id, await readJson(request)) })
    if (method === "DELETE") {
      await deleteOnboarding(env, id)
      return json({ deleted: true })
    }
  }

  if (path === "/api/admin/pricing") {
    if (method === "GET") return json(await loadPricing(env))
    if (method === "PUT") {
      const body = await readJson(request)
      return json(await savePricing(env, body.data, body.sha, email))
    }
  }

  throw new HttpError(404, "Not found.")
}

// ---------------------------------------------------------------- Hidden pricing

const PRICING = bundledPricing as PricingData
/** /pricing and its files (HTML, trailing slash, Next's .txt payloads). */
const PRICING_PATHS = /^\/pricing(\/.*|\.html|\.txt)?$/

/** The site's own 404 page, with a real 404 status. */
async function notFoundPage(request: Request, env: Env): Promise<Response> {
  const page = await env.ASSETS.fetch(new Request(new URL("/404.html", request.url)))
  const headers = new Headers(page.headers)
  headers.set("cache-control", "no-store")
  headers.set("x-robots-tag", "noindex")
  return new Response(page.body, { status: 404, headers })
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url)
    const isApi = url.pathname.startsWith("/api/")
    const isAdmin = url.pathname === "/admin" || url.pathname.startsWith("/admin/")

    if (!PRICING.published && PRICING_PATHS.test(url.pathname)) return notFoundPage(request, env)
    if (!isApi && !isAdmin) return env.ASSETS.fetch(request)
    // Public, no sign-in: the report button in client apps and sites.
    if (isReporterPath(url.pathname)) return handleReporterPublic(request, env, url)
    if (isApi && !url.pathname.startsWith("/api/admin/")) return json({ error: "Not found." }, 404)

    const email = await authorize(request, env)
    if (!email && isApi && (await verifyPulseToken(request, env))) {
      // The `pulse` command on Megulo's Mac: only its own routes, nothing else in the admin.
      try {
        const response = await handlePulseTerminal(request, env, url.pathname.replace(/\/+$/, ""))
        return response ?? json({ error: "Not found." }, 404)
      } catch (err) {
        if (err instanceof HttpError) return json({ error: err.message }, err.status)
        console.error(err)
        return json({ error: "Something went wrong. Check the Worker logs." }, 500)
      }
    }
    if (!email && isApi && (await verifyAgentToken(request, env))) {
      // The PR agent (tools/pr-agent): only its own routes, nothing else in the admin.
      try {
        const response = await handleAgentTerminal(request, env, url.pathname.replace(/\/+$/, ""))
        return response ?? json({ error: "Not found." }, 404)
      } catch (err) {
        if (err instanceof HttpError) return json({ error: err.message }, err.status)
        console.error(err)
        return json({ error: "Something went wrong. Check the Worker logs." }, 500)
      }
    }
    if (!email) {
      return isApi
        ? json({ error: "Sign in required." }, 401)
        : new Response(DENIED_PAGE, { status: 403, headers: { "content-type": "text/html; charset=utf-8" } })
    }

    if (isAdmin) {
      const page = await env.ASSETS.fetch(request)
      const headers = new Headers(page.headers)
      headers.set("cache-control", "no-store")
      headers.set("x-robots-tag", "noindex, nofollow")
      return new Response(page.body, { status: page.status, headers })
    }

    // No sweep here: it listed KV on every admin request (each Pulse poll too), which
    // ran into the free plan's 1,000 lists a day. The 15-minute cron does it.
    try {
      return await handleApi(request, env, url, email)
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message }, err.status)
      console.error(err)
      return json({ error: "Something went wrong. Check the Worker logs." }, 500)
    }
  },

  async scheduled(_controller, env): Promise<void> {
    await sweepRetired(env)
  },
} satisfies ExportedHandler<Env>
