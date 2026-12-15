// Shared by the site (src/data/pricing.ts) and the admin Worker (worker/).

export type PlanId = "website" | "website-local" | "store" | "app" | "app-website"

/** The plan values the current Stripe price and payment link were made for. */
export interface StripeSynced {
  monthly: number
  setupFee: number
  freeMonths: number
}

export interface PlanStripe {
  /** Empty for a new plan until the admin first saves it to Stripe. */
  productId: string
  /** Monthly recurring price for the plan. */
  priceId: string
  /** One-time setup fee product and price; null when the plan has no setup fee. */
  setupProductId: string | null
  setupPriceId: string | null
  paymentLinkId: string
  /** Stripe Payment Link: plan subscription plus any setup fee, promo codes allowed. */
  paymentLinkUrl: string
  /** What the price and link above charge. When it differs from the plan, the admin's next save updates Stripe. */
  synced?: StripeSynced
}

export interface CarePlan {
  id: PlanId
  name: string
  /** One line on who it's for. */
  summary: string
  monthly: number
  /** Minimum term in months. */
  minimumMonths: number
  /** One-time setup fee; 0 means none. */
  setupFee: number
  /** Months free at the start (a Stripe trial: card on file, first charge after). 0 means none. */
  freeMonths: number
  /** Hours of changes included each month. */
  includedHours: number
  features: string[]
  featured: boolean
  stripe: PlanStripe
}

export interface OneTimeBuild {
  name: string
  from: number
  carePlan: number
}

export interface PricingData {
  _comment?: string
  /** "test" while the payment links are Stripe sandbox links, "live" after. */
  stripeMode: "test" | "live"
  /**
   * Whether /pricing is public. While false the page 404s on the live site
   * (the Worker blocks it) and nothing links to it or lists it in the sitemap.
   */
  published: boolean
  plans: CarePlan[]
  oneTimeBuilds: OneTimeBuild[]
  hourlyRate: number
  hostingOnly: { website: number; app: number }
  promo: { couponId: string; headline: string; detail: string; validDays: number }
}

/** Stripe trial length for a plan's free months (Stripe allows up to 730 days). */
export function trialDays(freeMonths: number): number {
  return Math.min(730, Math.round((freeMonths * 365) / 12))
}

/** Whether Stripe still charges something other than what the plan says (or the plan has no Stripe link yet). */
export function stripeOutOfSync(plan: CarePlan): boolean {
  const s = plan.stripe
  if (!s.productId || !s.priceId || !s.paymentLinkId || !s.paymentLinkUrl) return true
  if (!s.synced) return false
  return s.synced.monthly !== plan.monthly || s.synced.setupFee !== plan.setupFee || s.synced.freeMonths !== plan.freeMonths
}
