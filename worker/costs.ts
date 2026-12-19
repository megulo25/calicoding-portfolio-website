import type { Env } from "./env"

// AWS costs per client, for the admin's client cards (GET /api/admin/costs).
//
// One Cost Explorer call (GetCostAndUsage, grouped by the "Client" cost
// allocation tag) covers last month and this month. Each call costs $0.01, so
// the answer is kept in KV for hours and a manual refresh is limited to once an
// hour. Runs only here in the Worker: the AWS keys are Worker secrets and never
// reach the browser.

const CACHE_KEY = "aws-costs:v1"
const FRESH_MS = 6 * 60 * 60 * 1000 // serve from cache for 6 hours
const MIN_REFRESH_MS = 60 * 60 * 1000 // "Refresh" at most once an hour
const TAG_KEY = "Client"
const ENDPOINT = "https://ce.us-east-1.amazonaws.com/"

export interface MonthCosts {
  /** First day of the month, YYYY-MM-DD. */
  start: string
  /** Day after the last day counted (exclusive), YYYY-MM-DD. */
  end: string
  /** Everything in the account for this period. */
  total: number
  /** Costs on resources with no Client tag (including everything from before a tag was added). */
  untagged: number
  /** Client tag value → cost. */
  clients: Record<string, number>
}

export interface CostsReport {
  configured: boolean
  currency: string
  /** [last month, this month to date]; empty when not configured or on error. */
  months: MonthCosts[]
  fetchedAt: number | null
  /** True when this answer came from the cache. */
  cached: boolean
  /** When a manual refresh may call Cost Explorer again. */
  refreshAfter: number | null
  error?: string
}

interface Cached {
  currency: string
  months: MonthCosts[]
  fetchedAt: number
}

export async function getCosts(env: Env, refresh: boolean): Promise<CostsReport> {
  if (!env.AWS_ACCESS_KEY_ID || !env.AWS_SECRET_ACCESS_KEY) {
    return { configured: false, currency: "USD", months: [], fetchedAt: null, cached: false, refreshAfter: null }
  }

  const cached = await env.ADMIN_KV.get<Cached>(CACHE_KEY, "json")
  const age = cached ? Date.now() - cached.fetchedAt : Infinity
  if (cached && (age < MIN_REFRESH_MS || (!refresh && age < FRESH_MS))) {
    return { configured: true, ...cached, cached: true, refreshAfter: cached.fetchedAt + MIN_REFRESH_MS }
  }

  try {
    const fresh = await fetchFromCostExplorer(env)
    await env.ADMIN_KV.put(CACHE_KEY, JSON.stringify(fresh), { expirationTtl: 7 * 24 * 60 * 60 })
    return { configured: true, ...fresh, cached: false, refreshAfter: fresh.fetchedAt + MIN_REFRESH_MS }
  } catch (err) {
    const error = err instanceof Error ? err.message : "Couldn't reach Cost Explorer."
    // Keep showing the last good numbers if there are any.
    if (cached) return { configured: true, ...cached, cached: true, refreshAfter: Date.now() + MIN_REFRESH_MS, error }
    return { configured: true, currency: "USD", months: [], fetchedAt: null, cached: false, refreshAfter: null, error }
  }
}

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10)
}

async function fetchFromCostExplorer(env: Env): Promise<Cached> {
  const now = new Date()
  const lastMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))
  const tomorrow = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1))

  const months = new Map<string, MonthCosts>()
  let currency = "USD"
  let token: string | undefined
  for (let page = 0; page < 5; page++) {
    const body: Record<string, unknown> = {
      TimePeriod: { Start: ymd(lastMonth), End: ymd(tomorrow) },
      Granularity: "MONTHLY",
      Metrics: ["UnblendedCost"],
      GroupBy: [{ Type: "TAG", Key: TAG_KEY }],
    }
    if (token) body.NextPageToken = token
    const res = (await callCostExplorer(env, "GetCostAndUsage", body)) as CostAndUsage
    for (const period of res.ResultsByTime ?? []) {
      const start = period.TimePeriod.Start
      const month = months.get(start) ?? { start, end: period.TimePeriod.End, total: 0, untagged: 0, clients: {} }
      for (const group of period.Groups ?? []) {
        const metric = group.Metrics?.UnblendedCost
        if (!metric) continue
        currency = metric.Unit || currency
        const amount = Number(metric.Amount) || 0
        // Group keys look like "Client$addis-market"; "Client$" means no tag.
        const value = (group.Keys?.[0] ?? "").replace(new RegExp(`^${TAG_KEY}\\$`), "")
        month.total += amount
        if (value) month.clients[value] = (month.clients[value] ?? 0) + amount
        else month.untagged += amount
      }
      months.set(start, month)
    }
    token = res.NextPageToken
    if (!token) break
  }

  return { currency, months: [...months.values()].sort((a, b) => a.start.localeCompare(b.start)), fetchedAt: Date.now() }
}

interface CostAndUsage {
  NextPageToken?: string
  ResultsByTime?: Array<{
    TimePeriod: { Start: string; End: string }
    Groups?: Array<{ Keys?: string[]; Metrics?: Record<string, { Amount: string; Unit: string }> }>
  }>
}

// ---------------------------------------------------------------------------
// Signed request (AWS Signature Version 4), with Web Crypto
// ---------------------------------------------------------------------------

const encoder = new TextEncoder()

function hex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("")
}

async function sha256(data: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", encoder.encode(data)))
}

async function hmac(key: ArrayBuffer | Uint8Array, data: string): Promise<ArrayBuffer> {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
  return crypto.subtle.sign("HMAC", k, encoder.encode(data))
}

async function callCostExplorer(env: Env, action: string, payload: unknown): Promise<unknown> {
  const region = "us-east-1"
  const service = "ce"
  const host = new URL(ENDPOINT).host
  const body = JSON.stringify(payload)
  const amzDate = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")
  const date = amzDate.slice(0, 8)

  const headers: Record<string, string> = {
    "content-type": "application/x-amz-json-1.1",
    host,
    "x-amz-date": amzDate,
    "x-amz-target": `AWSInsightsIndexService.${action}`,
  }
  if (env.AWS_SESSION_TOKEN) headers["x-amz-security-token"] = env.AWS_SESSION_TOKEN

  const names = Object.keys(headers).sort()
  const signedHeaders = names.join(";")
  const canonical = ["POST", "/", "", ...names.map((n) => `${n}:${headers[n]}`), "", signedHeaders, await sha256(body)].join("\n")
  const scope = `${date}/${region}/${service}/aws4_request`
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, await sha256(canonical)].join("\n")

  let key: ArrayBuffer = await hmac(encoder.encode(`AWS4${env.AWS_SECRET_ACCESS_KEY}`), date)
  for (const part of [region, service, "aws4_request"]) key = await hmac(key, part)
  const signature = hex(await hmac(key, toSign))

  // fetch sets Host itself from the URL.
  const sent = Object.fromEntries(Object.entries(headers).filter(([name]) => name !== "host"))
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      ...sent,
      authorization: `AWS4-HMAC-SHA256 Credential=${env.AWS_ACCESS_KEY_ID}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
    body,
  })
  const text = await res.text()
  if (!res.ok) {
    let message = text
    try {
      const err = JSON.parse(text) as { message?: string; Message?: string; __type?: string }
      message = err.message ?? err.Message ?? err.__type ?? text
    } catch {
      // Not JSON: keep the text.
    }
    throw new Error(`Cost Explorer said: ${message.slice(0, 300)}`)
  }
  return JSON.parse(text)
}
