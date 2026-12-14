import pricingJson from "../src/data/pricing.json"
import type { PricingData } from "../src/data/pricing-types"
import { HttpError, type Env } from "./env"
import { stripe, type StripeList } from "./stripe"

/**
 * Promo codes: single-use Stripe promotion codes on the "first month free"
 * coupon (100% off one month of a Care Plan, never the setup fee). Stripe
 * enforces single use, expiry and first-time-customer-only at checkout.
 */

const PRICING = pricingJson as PricingData
const COUPON_ID = PRICING.promo.couponId
// No 0/O or 1/I/L, so codes are easy to read aloud and type.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"

interface StripePromotionCode {
  id: string
  code: string
  active: boolean
  created: number
  expires_at: number | null
  max_redemptions: number | null
  times_redeemed: number
  metadata: Record<string, string>
}

export interface PromoCodeView {
  id: string
  code: string
  note: string
  status: "unused" | "used" | "expired" | "off"
  createdAt: number
  expiresAt: number | null
  link: string
}

function randomCode(): string {
  const chars: string[] = []
  // Rejection sampling so every character is equally likely.
  while (chars.length < 8) {
    for (const byte of crypto.getRandomValues(new Uint8Array(16))) {
      if (byte < 248 && chars.length < 8) chars.push(ALPHABET[byte % ALPHABET.length] ?? "A")
    }
  }
  return `MEGULO-${chars.slice(0, 4).join("")}-${chars.slice(4).join("")}`
}

function toView(env: Env, p: StripePromotionCode): PromoCodeView {
  const now = Math.floor(Date.now() / 1000)
  const used = p.max_redemptions !== null && p.times_redeemed >= p.max_redemptions
  const status = used ? "used" : !p.active ? "off" : p.expires_at !== null && p.expires_at < now ? "expired" : "unused"
  return {
    id: p.id,
    code: p.code,
    note: p.metadata.note ?? "",
    status,
    createdAt: p.created,
    expiresAt: p.expires_at,
    link: `${env.SITE_URL}/pricing?promo=${encodeURIComponent(p.code)}`,
  }
}

export async function listPromoCodes(env: Env): Promise<PromoCodeView[]> {
  const list = await stripe<StripeList<StripePromotionCode>>(env, "GET", "/promotion_codes", {
    coupon: COUPON_ID,
    limit: 100,
  })
  return list.data.map((p) => toView(env, p)).sort((a, b) => b.createdAt - a.createdAt)
}

export async function createPromoCode(env: Env, input: { note?: unknown; days?: unknown }): Promise<PromoCodeView> {
  const note = typeof input.note === "string" ? input.note.trim().slice(0, 200) : ""
  const days = typeof input.days === "number" ? Math.round(input.days) : PRICING.promo.validDays
  if (days < 1 || days > 365) throw new HttpError(400, "Days valid must be between 1 and 365.")

  const expiresAt = Math.floor(Date.now() / 1000) + days * 24 * 60 * 60
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const created = await stripe<StripePromotionCode>(env, "POST", "/promotion_codes", {
        coupon: COUPON_ID,
        code: randomCode(),
        max_redemptions: 1,
        expires_at: expiresAt,
        "restrictions[first_time_transaction]": true,
        "metadata[note]": note || undefined,
      })
      return toView(env, created)
    } catch (err) {
      // A random code that already exists is the only error worth retrying.
      if (!(err instanceof HttpError) || !/already exists/i.test(err.message)) throw err
    }
  }
  throw new HttpError(500, "Couldn't make a unique code. Try again.")
}

export async function deactivatePromoCode(env: Env, id: string): Promise<PromoCodeView> {
  if (!/^promo_[A-Za-z0-9]+$/.test(id)) throw new HttpError(400, "That isn't a promo code ID.")
  const updated = await stripe<StripePromotionCode>(env, "POST", `/promotion_codes/${id}`, { active: false })
  return toView(env, updated)
}
