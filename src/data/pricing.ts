// =============================================================================
// Pricing — read by the /pricing page, the terms and the admin.
//
// The editable values live in pricing.json. The admin at /admin updates that
// file (and keeps Stripe in sync), commits it, and the site redeploys. This
// file only adds types, derived values and the FAQ, so change prices in the
// admin rather than here.
// =============================================================================

import pricingJson from "./pricing.json"
import type { CarePlan, PricingData } from "./pricing-types"

export type { CarePlan, OneTimeBuild, PlanId, PricingData } from "./pricing-types"

export const PRICING = pricingJson as PricingData

export const CARE_PLANS: readonly CarePlan[] = PRICING.plans

/** "Own it outright" alternative: one-time build plus an optional lighter plan. */
export const ONE_TIME_BUILDS = PRICING.oneTimeBuilds

/** Rate for work beyond a plan's included hours. */
export const HOURLY_RATE = PRICING.hourlyRate

/** Monthly hosting-only price after the minimum term. */
export const HOSTING_ONLY = PRICING.hostingOnly

/** What a valid promo code gets the client. Must match the Stripe coupon. */
export const PROMO_OFFER = PRICING.promo

/** "$1,234" */
export function formatUsd(amount: number): string {
  return `$${amount.toLocaleString("en-US")}`
}

export const PRICING_FAQ = [
  {
    q: "Is the build really free?",
    a: "Yes. On a Care Plan you pay nothing for design and development. The monthly plan covers the build over the minimum term, plus hosting, updates and support for as long as you stay.",
  },
  {
    q: "What happens after the minimum term?",
    a: `Your plan continues month to month at the same price, and you can cancel with 30 days' notice. You can also switch to hosting only (${formatUsd(HOSTING_ONLY.website)} a month for a website, ${formatUsd(HOSTING_ONLY.app)} for an app).`,
  },
  {
    q: "Can I cancel early?",
    a: "Yes, by paying the remaining months of your minimum term. That same amount also buys out the code, so it becomes fully yours.",
  },
  {
    q: "Who owns my domain, accounts and code?",
    a: "Your domain, Google Business Profile, Stripe account and App Store and Google Play accounts are in your name from day one. The code is assigned to you once the minimum term ends or you buy it out.",
  },
  {
    q: "What isn't included?",
    a: `Third-party fees paid directly by you: card processing on your own sales, Apple's $99 yearly developer fee, your domain renewal, and text-message charges above a small allowance. Work beyond your included hours is ${formatUsd(HOURLY_RATE)} an hour, and new features are quoted up front.`,
  },
  {
    q: "How do I pay?",
    a: "Click Start your plan to check out securely with Stripe. Your card is charged monthly, and you get a link to update your card or download invoices any time. Prefer to talk first? Get a quote and we'll set it up together.",
  },
] as const
