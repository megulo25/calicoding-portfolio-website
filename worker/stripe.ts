import { HttpError, type Env } from "./env"

// Pinned so request shapes (for example promotion_codes[coupon]) keep working
// as Stripe's default version moves. Matches scripts/create-promo-code.mjs.
const STRIPE_VERSION = "2024-06-20"

export type StripeParams = Record<string, string | number | boolean | null | undefined>

export interface StripeList<T> {
  data: T[]
  has_more: boolean
}

export async function stripe<T>(env: Env, method: "GET" | "POST", path: string, params: StripeParams = {}): Promise<T> {
  if (!env.STRIPE_SECRET_KEY) throw new HttpError(503, "Stripe isn't connected yet: set the STRIPE_SECRET_KEY secret.")

  const body = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) body.append(key, String(value))
  }
  const query = body.toString()
  const url = `https://api.stripe.com/v1${path}${method === "GET" && query ? `?${query}` : ""}`

  const res = await fetch(url, {
    method,
    headers: {
      authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      "stripe-version": STRIPE_VERSION,
      ...(method === "POST" ? { "content-type": "application/x-www-form-urlencoded" } : {}),
    },
    ...(method === "POST" ? { body: query } : {}),
  })
  const data = (await res.json()) as T & { error?: { message?: string } }
  if (!res.ok) throw new HttpError(502, `Stripe: ${data.error?.message ?? `request failed (${res.status})`}`)
  return data
}

/** Whether the connected key is a sandbox/test key. */
export function isTestKey(env: Env): boolean {
  return (env.STRIPE_SECRET_KEY ?? "").startsWith("sk_test_") || (env.STRIPE_SECRET_KEY ?? "").startsWith("rk_test_")
}

export function dashboardUrl(env: Env, path: string): string {
  return `https://dashboard.stripe.com/${isTestKey(env) ? "test/" : ""}${path}`
}
