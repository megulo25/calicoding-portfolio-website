#!/usr/bin/env bun
/**
 * Create a single-use, expiring promo code for a Care Plan client.
 *
 *   STRIPE_SECRET_KEY=sk_live_... bun run promo -- --note "Addis Market" [--days 30]
 *
 * What the code gets: the first month of any Care Plan free (100% off the
 * Care Plan subscription for one month). Setup fees are not discounted.
 * This matches PROMO_OFFER in src/data/pricing.ts — change both together.
 *
 * How it's enforced (all by Stripe, not by this static site):
 *   - one redemption only (max_redemptions = 1), so it expires once used
 *   - expires after --days days (default 30) even if unused
 *   - only for a customer's first payment
 *   - only discounts products marked with metadata care_plan = "true"
 *
 * One-time Stripe setup (in the Dashboard):
 *   1. Create a product per Care Plan with a monthly price, and add the
 *      metadata key `care_plan` = `true` to each. Setup fees are separate
 *      one-time products WITHOUT that metadata.
 *   2. For each plan, create a Payment Link (subscription + setup fee) and turn
 *      on "Allow promotion codes".
 *   3. When sending a client their link, append ?prefilled_promo_code=CODE so
 *      the code is already filled in at checkout.
 *
 * The client can also enter the code on meguloabebe.com/pricing; it is carried
 * into their quote request so you know to add it to their payment link.
 */

const STRIPE_API = "https://api.stripe.com/v1"
// Pinned so the request format below keeps working as Stripe's API evolves.
const STRIPE_VERSION = "2024-06-20"
const COUPON_ID = "care-plan-first-month-free"
const SITE = "https://meguloabebe.com"
// No 0/O or 1/I/L, so codes are easy to read aloud and type.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"

function parseArgs(argv) {
  const args = { days: 30, note: "" }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--days") args.days = Number(argv[++i])
    else if (argv[i] === "--note") args.note = argv[++i] ?? ""
    else if (argv[i] === "--help" || argv[i] === "-h") args.help = true
  }
  return args
}

function randomCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(8))
  const chars = [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join("")
  return `MEGULO-${chars.slice(0, 4)}-${chars.slice(4)}`
}

async function stripe(method, path, params) {
  const key = process.env.STRIPE_SECRET_KEY
  const body = params ? new URLSearchParams(params).toString() : undefined
  const url = method === "GET" && body ? `${STRIPE_API}${path}?${body}` : `${STRIPE_API}${path}`
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      "Stripe-Version": STRIPE_VERSION,
      ...(method !== "GET" && { "Content-Type": "application/x-www-form-urlencoded" }),
    },
    body: method === "GET" ? undefined : body,
  })
  const json = await res.json()
  return { ok: res.ok, status: res.status, json }
}

async function carePlanProductIds() {
  const ids = []
  let startingAfter
  for (;;) {
    const { ok, json } = await stripe("GET", "/products", {
      active: "true",
      limit: "100",
      ...(startingAfter && { starting_after: startingAfter }),
    })
    if (!ok) throw new Error(json.error?.message ?? "Could not list products")
    for (const p of json.data) if (p.metadata?.care_plan === "true") ids.push(p.id)
    if (!json.has_more) return ids
    startingAfter = json.data.at(-1).id
  }
}

async function ensureCoupon() {
  const existing = await stripe("GET", `/coupons/${COUPON_ID}`)
  if (existing.ok) return existing.json

  const productIds = await carePlanProductIds()
  if (productIds.length === 0) {
    throw new Error(
      'No Care Plan products found. Add metadata care_plan = "true" to each Care Plan product in Stripe first.',
    )
  }
  const params = {
    id: COUPON_ID,
    name: "First month free",
    percent_off: "100",
    duration: "once",
  }
  productIds.forEach((id, i) => (params[`applies_to[products][${i}]`] = id))
  const created = await stripe("POST", "/coupons", params)
  if (!created.ok) throw new Error(created.json.error?.message ?? "Could not create coupon")
  console.log(`Created coupon "${COUPON_ID}" for ${productIds.length} Care Plan product(s).`)
  return created.json
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    console.log('Usage: STRIPE_SECRET_KEY=sk_... bun run promo -- --note "Client name" [--days 30]')
    return
  }
  if (!process.env.STRIPE_SECRET_KEY) {
    console.error("Set STRIPE_SECRET_KEY (a restricted key with Coupons, Promotion codes and Products access works).")
    process.exit(1)
  }
  if (!Number.isFinite(args.days) || args.days < 1 || args.days > 365) {
    console.error("--days must be between 1 and 365.")
    process.exit(1)
  }

  await ensureCoupon()

  const expiresAt = Math.floor(Date.now() / 1000) + args.days * 24 * 60 * 60
  // Retry on the rare chance a random code already exists.
  for (let attempt = 0; attempt < 3; attempt++) {
    const code = randomCode()
    const res = await stripe("POST", "/promotion_codes", {
      coupon: COUPON_ID,
      code,
      max_redemptions: "1",
      expires_at: String(expiresAt),
      "restrictions[first_time_transaction]": "true",
      ...(args.note && { "metadata[note]": args.note }),
    })
    if (res.ok) {
      const expires = new Date(expiresAt * 1000).toLocaleDateString("en-US", { dateStyle: "medium" })
      console.log(`\nPromo code: ${code}`)
      console.log(`Offer:      first month of any Care Plan free`)
      console.log(`Expires:    ${expires}, or as soon as it's used once`)
      if (args.note) console.log(`Note:       ${args.note}`)
      console.log(`\nSend the client: ${SITE}/pricing?promo=${code}`)
      console.log(`At payment, use: <their payment link>?prefilled_promo_code=${code}`)
      return
    }
    if (res.json.error?.code !== "resource_already_exists") {
      throw new Error(res.json.error?.message ?? `Stripe error ${res.status}`)
    }
  }
  throw new Error("Could not generate a unique code. Try again.")
}

main().catch((err) => {
  console.error(`Error: ${err.message}`)
  process.exit(1)
})
