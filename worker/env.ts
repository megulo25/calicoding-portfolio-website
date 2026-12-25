import type { PulseStore } from "./pulse/store"

/** Bindings, vars and secrets for the meguloabebe Worker (see wrangler.jsonc). */
export interface Env {
  /** The static Next.js export in ./out. */
  ASSETS: Fetcher
  /** The Pulse board (see worker/pulse/store.ts). */
  PULSE: DurableObjectNamespace<PulseStore>
  /** Payment links and prices waiting to be turned off after a redeploy, and client onboarding checklists. */
  ADMIN_KV: KVNamespace

  /** The one account allowed into /admin. */
  ADMIN_EMAIL: string
  /** Cloudflare Access team URL, e.g. https://meguloabebe.cloudflareaccess.com */
  ACCESS_TEAM_DOMAIN: string
  /** Audience (AUD) tags of the Access applications that guard /admin, comma-separated. */
  ACCESS_AUD: string
  /** owner/name of the site's GitHub repo. */
  GITHUB_REPO: string
  GITHUB_BRANCH: string
  SITE_URL: string
  /** Client ID of the Access service token the `pulse` command uses. Empty turns the command off. */
  PULSE_TOKEN_ID?: string
  /** Client ID of the Access service token the PR agent (tools/pr-agent) uses. Empty turns the agent's routes off. */
  AGENT_TOKEN_ID?: string
  /** "required" once the live Stripe account has a Terms of Service URL. */
  TERMS_CONSENT?: string
  /**
   * Base URL of the client reporter's API on Megulo's server, through its
   * Cloudflare Tunnel (no trailing /v1): https://reporter.meguloabebe.com.
   * Empty switches /api/reporter/* and the admin's Reports tab off.
   */
  REPORTER_API_URL?: string
  /** Per-address rate limits for /api/reporter (wrangler.jsonc "ratelimits"). */
  REPORTER_LIMIT?: RateLimit
  REPORTER_UPLOAD_LIMIT?: RateLimit
  /** One shared ceiling on recording uploads from everyone together. */
  REPORTER_UPLOAD_TOTAL?: RateLimit

  // Secrets: set with `wrangler secret put`, or in .dev.vars for local dev.
  STRIPE_SECRET_KEY?: string
  /** Fine-grained token with Contents: read and write on GITHUB_REPO only. */
  GITHUB_TOKEN?: string
  /**
   * AWS costs on the client cards: keys for an IAM identity allowed only
   * ce:GetCostAndUsage. Without them the cards show no costs.
   */
  AWS_ACCESS_KEY_ID?: string
  AWS_SECRET_ACCESS_KEY?: string
  /** Only for temporary credentials. */
  AWS_SESSION_TOKEN?: string
  /** The reporter's admin key (ADMIN_KEY in /etc/client-reporter/env on the server), for the Reports tab. */
  REPORTER_ADMIN_KEY?: string
  /** Shared secret the reporter server requires on every call (PROXY_SECRET in /etc/client-reporter/env). */
  REPORTER_PROXY_SECRET?: string
  /** Local dev only: lets this email in on localhost without Access. */
  DEV_ADMIN_EMAIL?: string
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  })
}
