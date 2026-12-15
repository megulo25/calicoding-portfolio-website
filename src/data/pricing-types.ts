// Shared by the site (src/data/pricing.ts) and the admin Worker (worker/).

export type PlanId = "website" | "store" | "app" | "app-website"

export interface PlanStripe {
  productId: string
  /** Monthly recurring price for the plan. */
  priceId: string
  /** One-time setup fee product and price; null when the plan has no setup fee. */
  setupProductId: string | null
  setupPriceId: string | null
  paymentLinkId: string
  /** Stripe Payment Link: plan subscription plus any setup fee, promo codes allowed. */
  paymentLinkUrl: string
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
