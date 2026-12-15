import type { PricingData } from "../src/data/pricing-types"
import type { Env } from "./env"
import { dashboardUrl, stripe, type StripeList } from "./stripe"

interface StripeSubscription {
  id: string
  status: string
  start_date: number
  /** When free months end; the minimum term counts from here. */
  trial_end: number | null
  current_period_end: number
  cancel_at_period_end: boolean
  customer: { id: string; name: string | null; email: string | null } | string
  items: { data: { price: { product: string; unit_amount: number | null } }[] }
}

export interface ClientView {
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

const CURRENT = new Set(["active", "trialing", "past_due", "unpaid", "paused"])

function monthsBetween(start: Date, end: Date): number {
  let months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + (end.getUTCMonth() - start.getUTCMonth())
  if (end.getUTCDate() < start.getUTCDate()) months -= 1
  return Math.max(0, months)
}

/** Current Care Plan subscribers, with where each stands in their minimum term. */
export async function listClients(env: Env, pricing: PricingData): Promise<ClientView[]> {
  const subs = await stripe<StripeList<StripeSubscription>>(env, "GET", "/subscriptions", {
    status: "all",
    limit: 100,
    "expand[]": "data.customer",
  })

  return subs.data
    .filter((s) => CURRENT.has(s.status))
    .map((s) => {
      const customer = typeof s.customer === "string" ? { id: s.customer, name: null, email: null } : s.customer
      const item = s.items.data[0]
      const plan = pricing.plans.find((p) => p.stripe.productId === item?.price.product)
      // The minimum term starts with the first payment, after any free months.
      const termStart = s.trial_end ?? s.start_date
      const monthsIn = termStart > Date.now() / 1000 ? 0 : monthsBetween(new Date(termStart * 1000), new Date())
      return {
        id: s.id,
        name: customer.name ?? "",
        email: customer.email ?? "",
        plan: plan?.name ?? "Other",
        status: s.status,
        monthly: (item?.price.unit_amount ?? 0) / 100,
        startedAt: s.start_date,
        minimumMonths: plan?.minimumMonths ?? null,
        monthsIn,
        monthsLeft: plan ? Math.max(0, plan.minimumMonths - monthsIn) : null,
        renewsAt: s.current_period_end,
        cancelsAtPeriodEnd: s.cancel_at_period_end,
        dashboardUrl: dashboardUrl(env, `subscriptions/${s.id}`),
      }
    })
    .sort((a, b) => b.startedAt - a.startedAt)
}
