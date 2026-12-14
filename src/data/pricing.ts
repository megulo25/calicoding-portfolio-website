// =============================================================================
// Pricing — single source of truth for the /pricing page.
//
// Care Plans: the build is free; the client pays monthly for a minimum term.
// Keep these numbers in sync with the Stripe products (see
// scripts/create-promo-code.mjs and research_notes/pricing-strategy.md).
// =============================================================================

export interface CarePlan {
  id: "website" | "store" | "app" | "app-website"
  name: string
  /** One line on who it's for. */
  summary: string
  monthly: number
  /** Minimum term in months. */
  minimumMonths: number
  /** One-time setup fee; 0 means none. */
  setupFee: number
  /** Hours of changes included each month. */
  includedHours: number
  features: readonly string[]
  featured?: boolean
  /** Stripe Payment Link: plan subscription plus any setup fee, promo codes allowed. */
  paymentLink: string
}

/**
 * Stripe Payment Links live here. These are SANDBOX (test-mode) links: swap
 * each path for the live link once the live Stripe account is activated, or
 * real clients will land on a test checkout. See research_notes/stripe-setup.md.
 */
const STRIPE_CHECKOUT = "https://buy.stripe.com"

export const CARE_PLANS: readonly CarePlan[] = [
  {
    id: "website",
    paymentLink: `${STRIPE_CHECKOUT}/test_6oU9AU95gh2D42Z7I97Vm00`,
    name: "Website",
    summary: "A fast, custom site for a local business or nonprofit.",
    monthly: 199,
    minimumMonths: 12,
    setupFee: 0,
    includedHours: 1,
    features: [
      "Custom design, up to 8 pages",
      "Hosting, SSL and domain setup",
      "Contact form and Google Maps",
      "Google Business Profile and SEO setup",
      "Security updates and monitoring",
    ],
  },
  {
    id: "store",
    paymentLink: `${STRIPE_CHECKOUT}/test_bJeaEYa9k5jV7fb1jL7Vm01`,
    name: "Online Store",
    summary: "Sell online with your own store, not a marketplace.",
    monthly: 399,
    minimumMonths: 12,
    setupFee: 500,
    includedHours: 2,
    features: [
      "Everything in Website",
      "Product catalog with variants",
      "Secure Stripe checkout",
      "Order emails and an owner dashboard",
      "Pickup, delivery or shipping options",
    ],
    featured: true,
  },
  {
    id: "app",
    paymentLink: `${STRIPE_CHECKOUT}/test_6oU8wQ4P05jVdDze6x7Vm02`,
    name: "Mobile App",
    summary: "Your own app on the App Store and Google Play.",
    monthly: 799,
    minimumMonths: 24,
    setupFee: 2000,
    includedHours: 4,
    features: [
      "iPhone and Android from one codebase",
      "Login, push notifications and a backend",
      "App Store and Google Play publishing",
      "Yearly iOS and Android updates",
      "Crash monitoring and bug fixes",
    ],
  },
  {
    id: "app-website",
    paymentLink: `${STRIPE_CHECKOUT}/test_3cI3cw95g5jV42ZbYp7Vm03`,
    name: "App + Website",
    summary: "An app and a matching website, managed together.",
    monthly: 999,
    minimumMonths: 24,
    setupFee: 2000,
    includedHours: 5,
    features: [
      "Everything in Mobile App",
      "Everything in Website",
      "App Store links and app landing page",
      "One shared design across both",
    ],
  },
] as const

/** "Own it outright" alternative: one-time build plus an optional lighter plan. */
export const ONE_TIME_BUILDS = [
  { name: "Website", from: 3500, carePlan: 99 },
  { name: "Online Store", from: 8000, carePlan: 199 },
  { name: "Mobile App", from: 20000, carePlan: 499 },
] as const

/** Rate for work beyond a plan's included hours. */
export const HOURLY_RATE = 125

/** What a valid promo code gets the client. Must match the Stripe coupon. */
export const PROMO_OFFER = {
  headline: "First month free",
  detail: "Your first month of any Care Plan is on me. Setup fees aren't included.",
  /** Codes are generated in Stripe, single-use, and expire after this many days. */
  validDays: 30,
} as const

export const PRICING_FAQ = [
  {
    q: "Is the build really free?",
    a: "Yes. On a Care Plan you pay nothing for design and development. The monthly plan covers the build over the minimum term, plus hosting, updates and support for as long as you stay.",
  },
  {
    q: "What happens after the minimum term?",
    a: "Your plan continues month to month at the same price, and you can cancel with 30 days' notice. You can also switch to hosting only ($49 a month for a website, $149 for an app).",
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
    a: `Third-party fees paid directly by you: Stripe's card processing, Apple's $99 yearly developer fee, your domain renewal, and text-message charges above a small allowance. Work beyond your included hours is $${HOURLY_RATE} an hour, and new features are quoted up front.`,
  },
  {
    q: "How do I pay?",
    a: "Click Start your plan to check out securely with Stripe. Your card is charged monthly, and you get a link to update your card or download invoices any time. Prefer to talk first? Get a quote and we'll set it up together.",
  },
] as const

/** "$1,234" */
export function formatUsd(amount: number): string {
  return `$${amount.toLocaleString("en-US")}`
}
