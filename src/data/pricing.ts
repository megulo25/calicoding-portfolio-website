// =============================================================================
// Pricing — read by the /pricing page, the terms and the admin.
//
// The editable values live in pricing.json. The admin at /admin updates that
// file (and keeps Stripe in sync), commits it, and the site redeploys. This
// file only adds types, derived values and the FAQ, so change prices in the
// admin rather than here.
// =============================================================================

import pricingJson from "./pricing.json"
import type { CarePlan, PlanId, PricingData } from "./pricing-types"

export type { CarePlan, OneTimeBuild, PlanId, PricingData } from "./pricing-types"

export const PRICING = pricingJson as PricingData

/** Whether /pricing is public. Flip `published` in pricing.json to show it again. */
export const PRICING_PUBLISHED = PRICING.published

export const CARE_PLANS: readonly CarePlan[] = PRICING.plans

/** "Own it outright" alternative: one-time build plus an optional lighter plan. */
export const ONE_TIME_BUILDS = PRICING.oneTimeBuilds

/** Rate for work beyond a plan's included hours. */
export const HOURLY_RATE = PRICING.hourlyRate

/** Monthly hosting-only price after the minimum term. */
export const HOSTING_ONLY = PRICING.hostingOnly

/** What a valid promo code gets the client. Must match the Stripe coupon. */
export const PROMO_OFFER = PRICING.promo

/**
 * Hosting costs each plan covers a month. Above it two months running, free
 * months can end early (with 30 days' notice); on a paid plan the extra is
 * billed at cost. Quoted in the terms and the FAQ.
 */
export const HOSTING_ALLOWANCE = 15

/** "6 months free for websites and stores, 3 for apps": plans grouped by their free months. */
export function freeMonthsSummary(): string {
  const groups = new Map<number, string[]>()
  for (const p of CARE_PLANS) {
    if (p.freeMonths > 0) groups.set(p.freeMonths, [...(groups.get(p.freeMonths) ?? []), p.name])
  }
  return [...groups.entries()]
    .map(([months, names]) => `${names.join(", ")}: ${months} ${months === 1 ? "month" : "months"}`)
    .join("; ")
}

/** "$1,234" */
export function formatUsd(amount: number): string {
  return `$${amount.toLocaleString("en-US")}`
}

// ---------------------------------------------------------------------------
// What's included: the full list under the plan cards on /pricing. Only list
// work that is actually delivered, worded as what I do, never as a promise of
// results (no rankings, uptime figures or speed scores).
// ---------------------------------------------------------------------------

/** true shows a check; a string shows that text (e.g. "2 hours"). */
export type IncludedValue = true | string

export interface IncludedRow {
  label: string
  /** One plain sentence on what it means for the client. */
  detail?: string
  /** Which plans include it. Plans left out show as not included. */
  plans: Partial<Record<PlanId, IncludedValue>>
}

export interface IncludedGroup {
  title: string
  rows: IncludedRow[]
}

function on(...ids: PlanId[]): Partial<Record<PlanId, IncludedValue>> {
  return Object.fromEntries(ids.map((id) => [id, true]))
}

const ALL = on("website", "website-local", "store", "app", "app-website")
const SITE = on("website", "website-local", "store", "app-website")
const LOCAL = on("website-local", "store")
const STORE = on("store")
const APP = on("app", "app-website")

/** The one-line summary above the table. */
export const INCLUDED_IN_EVERY_PLAN =
  "Every plan includes custom design, secure hosting, security updates, error monitoring, backups, domain and email setup, launch support and help from me by email."

export const INCLUDED: readonly IncludedGroup[] = [
  {
    title: "Your website or app",
    rows: [
      { label: "Custom design", detail: "Made for your business, not a template.", plans: ALL },
      {
        label: "Website pages",
        plans: { website: "Up to 5", "website-local": "Up to 10", store: "Up to 10", "app-website": "Up to 5" },
      },
      { label: "Mobile-friendly design", detail: "Looks right and works well on phones, tablets and computers.", plans: SITE },
      { label: "Quote or contact form and map", detail: "Visitors can ask for a quote, reach you and find your location.", plans: SITE },
      { label: "Online booking", detail: "Customers book appointments or calls on your site.", plans: LOCAL },
      {
        label: "Page text and stock photos",
        detail: "I draft your page text for you to edit, and add licensed stock photos where you don't have your own.",
        plans: SITE,
      },
      { label: "App for iPhone and Android", detail: "One app, built for both kinds of phone.", plans: APP },
      {
        label: "Customer accounts and notifications",
        detail: "Your customers can sign in, and you can send messages to their phones.",
        plans: APP,
      },
      { label: "A page for your app", detail: "With download links, on your website.", plans: on("app-website") },
      { label: "One look across your app and website", plans: on("app-website") },
      {
        label: "Brand video",
        detail: "A short video of your business, filmed and edited by me, for the top of your homepage or your app.",
        plans: ALL,
      },
      {
        label: "Accessibility basics",
        detail: "Easy-to-read text, image descriptions and support for screen readers, so more people can use it.",
        plans: ALL,
      },
    ],
  },
  {
    title: "Selling online",
    rows: [
      { label: "Product catalog", detail: "With sizes, colors and other options.", plans: STORE },
      { label: "Secure online checkout", detail: "Card payments handled by a trusted payment provider.", plans: STORE },
      {
        label: "Order emails and an owner dashboard",
        detail: "Customers get a confirmation, and you see every order in one place.",
        plans: STORE,
      },
      { label: "Pickup, delivery or shipping options", plans: STORE },
    ],
  },
  {
    title: "Safe and fast",
    rows: [
      { label: "Secure hosting", detail: "Your site is kept online for you. No hosting bills of your own.", plans: SITE },
      { label: "Secure hosting for your app", detail: "For your app's accounts and data.", plans: APP },
      {
        label: "SSL encryption (HTTPS)",
        detail: "The padlock in the browser: information sent to and from your site is encrypted.",
        plans: SITE,
      },
      { label: "Fast loading", detail: "Images and pages are optimized so they open quickly.", plans: SITE },
      { label: "Security updates", detail: "I keep everything behind the scenes up to date.", plans: ALL },
      { label: "Error monitoring", detail: "I get an alert when something breaks.", plans: ALL },
      { label: "Regular backups", detail: "Copies of your site and data, so they can be restored if something goes wrong.", plans: ALL },
    ],
  },
  {
    title: "Getting found",
    rows: [
      {
        label: "Search engine optimization setup",
        detail: "Page titles, descriptions and link previews, so search results and shared links show your business clearly.",
        plans: SITE,
      },
      {
        label: "Site submitted to search engines",
        detail: "Set up in Google Search Console, so Google knows your site exists and you can see what people search to find it.",
        plans: SITE,
      },
      {
        label: "Business details for search engines and AI assistants",
        detail: "Your hours, services and location marked up in the format Google and AI search tools read.",
        plans: SITE,
      },
      {
        label: "Google Business Profile setup",
        detail: "Your hours, address and phone number, where local customers look on Google Search and Maps.",
        plans: SITE,
      },
      {
        label: "Local SEO",
        detail: "Pages and wording for the neighborhoods you serve and the services people search for.",
        plans: LOCAL,
      },
      { label: "A Google Business Profile post every month", plans: LOCAL },
      { label: "Review requests", detail: "A simple way to ask happy customers for a Google review.", plans: LOCAL },
      { label: "Monthly report", detail: "Visits, searches, calls and bookings, in plain words.", plans: LOCAL },
      { label: "Visitor analytics", detail: "See how many people visit, what they read and where they come from.", plans: SITE },
      {
        label: "App store listings",
        detail: "Screenshots, a description and search keywords for your app's store pages.",
        plans: APP,
      },
    ],
  },
  {
    title: "Your name and email",
    rows: [
      { label: "Domain setup", detail: "Your web address, like yourbusiness.com, registered in your name.", plans: ALL },
      {
        label: "Business email setup",
        detail: "An address like hello@yourbusiness.com. Mailbox fees are paid to your email provider.",
        plans: ALL,
      },
    ],
  },
  {
    title: "Launch and ongoing care",
    rows: [
      { label: "Launch support", detail: "Final testing, going live, and a walkthrough of how everything works.", plans: ALL },
      { label: "App store submission", detail: "I submit your app and make any changes the stores ask for.", plans: APP },
      { label: "Yearly updates for new iPhone and Android versions", plans: APP },
      { label: "Bug fixes in your app", plans: APP },
      { label: "Help by email, straight from me", plans: ALL },
      {
        label: "Changes every month",
        detail: "New photos, text, pages or small features.",
        plans: Object.fromEntries(
          PRICING.plans.map((p) => [p.id, `${p.includedHours} ${p.includedHours === 1 ? "hour" : "hours"}`]),
        ),
      },
    ],
  },
]

export const PRICING_FAQ = [
  {
    q: "Is the build really free?",
    a: "Yes. On a Care Plan you pay nothing for design and development. The monthly plan covers the build over the minimum term, plus hosting, updates and support for as long as you stay.",
  },
  {
    q: "How do the free months work?",
    a: `Every plan starts free (${freeMonthsSummary()}). You add a card at checkout and nothing is charged until the free months end. Your first payment starts the minimum term. Each plan covers up to ${formatUsd(HOSTING_ALLOWANCE)} a month of hosting; if your hosting costs go over that two months in a row, I'll give you 30 days' notice before the free months end early.`,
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
    a: `Third-party fees paid directly by you: card processing on your own sales, Apple's $99 yearly developer fee, your domain renewal, email mailbox fees from your email provider, and text-message charges above a small allowance. Work beyond your included hours is ${formatUsd(HOURLY_RATE)} an hour, and new features are quoted up front.`,
  },
  {
    q: "How do I pay?",
    a: "Click Start your plan to check out securely with Stripe. Your card is saved there and charged monthly once your free months end, and you get a link to update your card or download invoices any time. Prefer to talk first? Get a quote and we'll set it up together.",
  },
] as const
