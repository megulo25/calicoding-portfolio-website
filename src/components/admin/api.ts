// Client-side helpers and response types for the admin API (worker/index.ts).

import type { PricingData } from "@/data/pricing-types"

export interface Me {
  email: string
  stripeConnected: boolean
  stripeTestMode: boolean
  githubConnected: boolean
  /** REPORTER_API_URL and REPORTER_ADMIN_KEY are both set (worker/reporter.ts). */
  reportsConfigured: boolean
  pendingRetirements: number
}

export interface PromoCode {
  id: string
  code: string
  note: string
  status: "unused" | "used" | "expired" | "off"
  createdAt: number
  expiresAt: number | null
  link: string
}

export interface Client {
  id: string
  name: string
  email: string
  plan: string
  status: string
  monthly: number
  startedAt: number
  minimumMonths: number | null
  monthsIn: number
  monthsLeft: number | null
  renewsAt: number
  cancelsAtPeriodEnd: boolean
  dashboardUrl: string
}

export interface PricingResponse {
  data: PricingData
  sha: string
}

export interface SaveResponse extends PricingResponse {
  commitUrl: string
  stripeChanges: string[]
  /** Set when the save went through but something needs doing by hand. */
  warning?: string
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(`/api/admin${path}`, {
    method: init?.method ?? "GET",
    credentials: "same-origin",
    headers: init?.body === undefined ? {} : { "content-type": "application/json" },
    ...(init?.body === undefined ? {} : { body: JSON.stringify(init.body) }),
  })
  const data = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Request failed (${res.status})`)
  return data
}

export function formatDate(seconds: number | null): string {
  if (seconds === null) return "—"
  return new Date(seconds * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
}

/** GET /api/admin/costs (worker/costs.ts): AWS costs by Client tag. */
export interface MonthCosts {
  start: string
  end: string
  total: number
  untagged: number
  clients: Record<string, number>
}

export interface CostsReport {
  configured: boolean
  currency: string
  /** [last month, this month to date]. */
  months: MonthCosts[]
  fetchedAt: number | null
  cached: boolean
  refreshAfter: number | null
  error?: string
}
