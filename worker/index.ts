import { authorize } from "./access"
import { listClients } from "./clients"
import { HttpError, json, type Env } from "./env"
import {
  addItem,
  createOnboarding,
  deleteItem,
  deleteOnboarding,
  getOnboarding,
  listOnboarding,
  updateItem,
  updateOnboarding,
} from "./onboarding"
import { loadPricing, pendingRetirements, savePricing, sweepRetired } from "./pricing"
import { createPromoCode, deactivatePromoCode, listPromoCodes } from "./promo"
import { isTestKey } from "./stripe"
import bundledPricing from "../src/data/pricing.json"
import type { PricingData } from "../src/data/pricing-types"

/**
 * meguloabebe.com: serves the static Next.js export from ./out, and runs the
 * admin (/admin and /api/admin/*) for the one account Cloudflare Access lets in.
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

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const url = new URL(request.url)
    const isApi = url.pathname.startsWith("/api/")
    const isAdmin = url.pathname === "/admin" || url.pathname.startsWith("/admin/")

    if (!isApi && !isAdmin) return env.ASSETS.fetch(request)
    if (isApi && !url.pathname.startsWith("/api/admin/")) return json({ error: "Not found." }, 404)

    const email = await authorize(request, env)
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

    ctx.waitUntil(sweepRetired(env).catch((err: unknown) => console.error("sweep failed", err)))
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
