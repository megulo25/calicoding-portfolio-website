import bundledPricing from "../src/data/pricing.json"
import { stripeOutOfSync, trialDays, type CarePlan, type OneTimeBuild, type PricingData } from "../src/data/pricing-types"
import { HttpError, type Env } from "./env"
import { PRICING_PATH, readRepoFile, sleep, UnconfirmedWriteError, writeRepoFile } from "./github"
import { stripe } from "./stripe"

/**
 * Saving pricing:
 *  1. Check the edits.
 *  2. In Stripe: rename products, and for a changed monthly price, setup fee or
 *     number of free months create new prices and a new payment link (Stripe
 *     prices can't change). A plan whose Stripe objects don't match it yet (a
 *     new plan, or prices changed in pricing.json directly) is brought up to
 *     date the same way: plan.stripe.synced records what Stripe charges.
 *  3. Commit pricing.json to main. It goes live with the next release.
 *  4. Old links and prices stay on until the new site is live, then the cron
 *     sweep turns them off (see RETIRE_AFTER_MS and usedByLiveSite).
 * If the commit fails, the new Stripe objects are turned off again. If GitHub doesn't
 * make clear whether it went through, they stay on.
 */

const RETIRE_AFTER_MS = 15 * 60 * 1000
const RETIRE_PREFIX = "retire:"
/**
 * Set while anything waits under RETIRE_PREFIX. A KV read is cheap (100,000 a day on the free
 * plan) but a list counts against a 1,000 a day limit, so the sweep and the admin's count only
 * list when this says there's something to find.
 */
const RETIRE_PENDING_KEY = "retire-pending"

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

export async function loadPricing(env: Env): Promise<{ data: PricingData; sha: string }> {
  const { text, sha } = await readRepoFile(env, PRICING_PATH)
  return { data: JSON.parse(text) as PricingData, sha }
}

// ---------------------------------------------------------------------------
// Validation: only the fields the admin may edit; Stripe IDs come from the repo.
// ---------------------------------------------------------------------------

function money(value: unknown, label: string, max = 100_000): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > max) {
    throw new HttpError(400, `${label} must be a whole number of dollars from 0 to ${max.toLocaleString("en-US")}.`)
  }
  return value
}

function text(value: unknown, label: string, maxLength: number): string {
  if (typeof value !== "string" || !value.trim()) throw new HttpError(400, `${label} can't be empty.`)
  if (value.trim().length > maxLength) throw new HttpError(400, `${label} must be ${maxLength} characters or fewer.`)
  return value.trim()
}

function applyEdits(current: PricingData, input: unknown): PricingData {
  if (!input || typeof input !== "object") throw new HttpError(400, "Send the pricing to save.")
  const edits = input as Partial<Record<keyof PricingData, unknown>>
  const next: PricingData = structuredClone(current)
  if (edits.published !== undefined) {
    if (typeof edits.published !== "boolean") throw new HttpError(400, "Choose whether the pricing page is public.")
    next.published = edits.published
  }

  const plans = Array.isArray(edits.plans) ? (edits.plans as Partial<CarePlan>[]) : []
  if (plans.length !== current.plans.length) throw new HttpError(400, "Plans can be edited but not added or removed here.")
  next.plans = current.plans.map((plan) => {
    const edit = plans.find((p) => p.id === plan.id)
    if (!edit) throw new HttpError(400, `Missing the ${plan.name} plan.`)
    const name = text(edit.name, "Plan name", 40)
    const features = Array.isArray(edit.features) ? edit.features : []
    if (features.length < 1 || features.length > 10) throw new HttpError(400, `${name}: list 1 to 10 features.`)
    return {
      ...plan,
      name,
      summary: text(edit.summary, `${name} summary`, 120),
      monthly: money(edit.monthly, `${name} monthly price`, 10_000),
      setupFee: money(edit.setupFee, `${name} setup fee`),
      minimumMonths: money(edit.minimumMonths, `${name} minimum term`, 60),
      freeMonths: money(edit.freeMonths, `${name} free months`, 24),
      includedHours: money(edit.includedHours, `${name} included hours`, 100),
      features: features.map((f, i) => text(f, `${name} feature ${i + 1}`, 80)),
      featured: edit.featured === true,
    }
  })
  if (next.plans.some((p) => p.monthly < 1)) throw new HttpError(400, "Every plan needs a monthly price above $0.")
  if (next.plans.some((p) => p.minimumMonths < 1)) throw new HttpError(400, "Every plan needs a minimum term of at least 1 month.")

  const builds = Array.isArray(edits.oneTimeBuilds) ? (edits.oneTimeBuilds as Partial<OneTimeBuild>[]) : []
  if (builds.length !== current.oneTimeBuilds.length) throw new HttpError(400, "Send all the one-time builds.")
  next.oneTimeBuilds = builds.map((b, i) => ({
    name: text(b.name, `One-time build ${i + 1} name`, 40),
    from: money(b.from, `One-time build ${i + 1} price`, 1_000_000),
    carePlan: money(b.carePlan, `One-time build ${i + 1} care plan`, 10_000),
  }))

  next.hourlyRate = money(edits.hourlyRate, "Hourly rate", 1_000)
  const hosting = (edits.hostingOnly ?? {}) as Partial<PricingData["hostingOnly"]>
  next.hostingOnly = {
    website: money(hosting.website, "Website hosting-only price", 10_000),
    app: money(hosting.app, "App hosting-only price", 10_000),
  }
  const promo = (edits.promo ?? {}) as Partial<PricingData["promo"]>
  next.promo = {
    ...current.promo,
    headline: text(promo.headline, "Promo headline", 40),
    detail: text(promo.detail, "Promo detail", 160),
    validDays: Math.max(1, money(promo.validDays, "Promo days valid", 365)),
  }
  return next
}

// ---------------------------------------------------------------------------
// Stripe sync
// ---------------------------------------------------------------------------

function termsMessage(plan: CarePlan): string {
  const free =
    plan.freeMonths > 0
      ? ` Your first ${plan.freeMonths} ${plan.freeMonths === 1 ? "month is" : "months are"} free: your card is saved now and first charged when they end.`
      : ""
  const setup = plan.setupFee > 0 ? " The setup fee is non-refundable once work starts." : ""
  return `By subscribing, you agree to the Terms of Service at meguloabebe.com/terms, including the ${plan.minimumMonths}-month minimum term, which starts with your first payment.${free}${setup} Cancel early by paying the remaining months.`
}

function linkSettings(env: Env, plan: CarePlan): Record<string, string | boolean> {
  return {
    "custom_fields[0][key]": "terms_agreement",
    "custom_fields[0][type]": "dropdown",
    "custom_fields[0][label][type]": "custom",
    "custom_fields[0][label][custom]": "Terms of Service (meguloabebe.com/terms)",
    "custom_fields[0][dropdown][options][0][label]": "I agree",
    "custom_fields[0][dropdown][options][0][value]": "agreed",
    "custom_text[submit][message]": termsMessage(plan),
    ...(env.TERMS_CONSENT === "required" ? { "consent_collection[terms_of_service]": "required" } : {}),
  }
}

interface Created {
  links: string[]
  prices: string[]
}

async function syncPlan(env: Env, before: CarePlan, after: CarePlan, created: Created, retire: string[]): Promise<CarePlan> {
  const s = { ...after.stripe }
  // What Stripe charges now. Without a record, the last saved values are what Stripe has.
  const was = s.synced ?? { monthly: before.monthly, setupFee: before.setupFee, freeMonths: before.freeMonths ?? 0 }

  if (!s.productId) {
    const product = await stripe<{ id: string }>(env, "POST", "/products", {
      name: `${after.name} Care Plan`,
      description: `${after.summary} ${after.minimumMonths}-month minimum.`,
      "metadata[plan_id]": after.id,
    })
    s.productId = product.id
  } else if (before.name !== after.name || before.summary !== after.summary || before.minimumMonths !== after.minimumMonths) {
    await stripe(env, "POST", `/products/${s.productId}`, {
      name: `${after.name} Care Plan`,
      description: `${after.summary} ${after.minimumMonths}-month minimum.`,
    })
  }

  const priceChanged = !s.priceId || was.monthly !== after.monthly
  const setupChanged = was.setupFee !== after.setupFee
  const freeChanged = was.freeMonths !== after.freeMonths

  if (priceChanged) {
    const price = await stripe<{ id: string }>(env, "POST", "/prices", {
      product: s.productId,
      currency: "usd",
      unit_amount: after.monthly * 100,
      "recurring[interval]": "month",
    })
    created.prices.push(price.id)
    await stripe(env, "POST", `/products/${s.productId}`, { default_price: price.id })
    if (s.priceId) retire.push(`price:${s.priceId}`)
    s.priceId = price.id
  }

  if (setupChanged) {
    if (s.setupPriceId) retire.push(`price:${s.setupPriceId}`)
    if (after.setupFee > 0) {
      if (!s.setupProductId) {
        const product = await stripe<{ id: string }>(env, "POST", "/products", {
          name: `${after.name} setup fee`,
          description: `One-time setup for a ${after.name} Care Plan.`,
          "metadata[setup_fee]": after.id,
        })
        s.setupProductId = product.id
      }
      const setup = await stripe<{ id: string }>(env, "POST", "/prices", {
        product: s.setupProductId,
        currency: "usd",
        unit_amount: after.setupFee * 100,
      })
      created.prices.push(setup.id)
      s.setupPriceId = setup.id
    } else {
      s.setupPriceId = null
    }
  }

  if (priceChanged || setupChanged || freeChanged || !s.paymentLinkId || !s.paymentLinkUrl) {
    const link = await stripe<{ id: string; url: string }>(env, "POST", "/payment_links", {
      "line_items[0][price]": s.priceId,
      "line_items[0][quantity]": 1,
      ...(s.setupPriceId ? { "line_items[1][price]": s.setupPriceId, "line_items[1][quantity]": 1 } : {}),
      // Free months are a trial: the card is collected at checkout and first charged when the trial ends.
      ...(after.freeMonths > 0 ? { "subscription_data[trial_period_days]": trialDays(after.freeMonths) } : {}),
      "subscription_data[metadata][plan_id]": after.id,
      payment_method_collection: "always",
      allow_promotion_codes: true,
      "phone_number_collection[enabled]": true,
      "metadata[plan_id]": after.id,
      ...linkSettings(env, after),
    })
    created.links.push(link.id)
    if (s.paymentLinkId) retire.push(`link:${s.paymentLinkId}`)
    s.paymentLinkId = link.id
    s.paymentLinkUrl = link.url
  } else if (before.minimumMonths !== after.minimumMonths) {
    await stripe(env, "POST", `/payment_links/${s.paymentLinkId}`, linkSettings(env, after))
  }

  s.synced = { monthly: after.monthly, setupFee: after.setupFee, freeMonths: after.freeMonths }
  return { ...after, stripe: s }
}

async function turnOff(env: Env, item: string): Promise<void> {
  const [kind, id] = item.split(":")
  if (kind === "link" && id) await stripe(env, "POST", `/payment_links/${id}`, { active: false })
  if (kind === "price" && id) await stripe(env, "POST", `/prices/${id}`, { active: false })
}

// ---------------------------------------------------------------------------
// Saving
// ---------------------------------------------------------------------------

export interface SaveResult {
  data: PricingData
  sha: string
  commitUrl: string
  stripeChanges: string[]
  /** Set when the save went through but something needs doing by hand. */
  warning?: string
}

export async function savePricing(env: Env, input: unknown, baseSha: unknown, email: string): Promise<SaveResult> {
  const current = await loadPricing(env)
  if (typeof baseSha === "string" && baseSha !== current.sha) {
    throw new HttpError(409, "Pricing changed somewhere else since you opened it. Reload and try again.")
  }
  const edited = applyEdits(current.data, input)
  // A save with no edits still goes ahead when Stripe needs bringing up to date.
  if (JSON.stringify(edited) === JSON.stringify(current.data) && !edited.plans.some(stripeOutOfSync)) {
    throw new HttpError(400, "Nothing changed.")
  }

  const created: Created = { links: [], prices: [] }
  const retire: string[] = []
  const stripeChanges: string[] = []
  let commit: Awaited<ReturnType<typeof writeRepoFile>>
  try {
    const plans: CarePlan[] = []
    for (const after of edited.plans) {
      const before = current.data.plans.find((p) => p.id === after.id)
      if (!before) throw new HttpError(400, `Unknown plan ${after.id}.`)
      const synced = await syncPlan(env, before, after, created, retire)
      if (synced.stripe.paymentLinkId !== before.stripe.paymentLinkId) {
        stripeChanges.push(before.stripe.paymentLinkId ? `${synced.name}: new price and payment link` : `${synced.name}: created in Stripe`)
      }
      plans.push(synced)
    }
    edited.plans = plans

    const changed = edited.plans.filter((p, i) => JSON.stringify(p) !== JSON.stringify(current.data.plans[i])).map((p) => p.name)
    const visibility =
      edited.published !== current.data.published
        ? edited.published
          ? "Show the pricing page to the public"
          : "Hide the pricing page from the public"
        : null
    const summary = changed.length
      ? `Update ${changed.join(", ")} pricing${visibility ? ` and ${visibility.charAt(0).toLowerCase()}${visibility.slice(1)}` : ""}`
      : visibility ?? "Update pricing details"
    const text = `${JSON.stringify(edited, null, 2)}\n`
    commit = await writeRepoFile(env, PRICING_PATH, text, current.sha, `${summary}\n\nSaved from the admin by ${email}.`)
  } catch (err) {
    if (err instanceof UnconfirmedWriteError) {
      // pricing.json may point at the new Stripe objects, and an unused link that's on does less harm
      // than a published one that's off. The old ones aren't queued either: they may still be in use.
      console.error("Unconfirmed pricing save. Left on in Stripe:", {
        new: [...created.links.map((id) => `link:${id}`), ...created.prices.map((id) => `price:${id}`)].join(", "),
        replacedIfSaved: retire.join(", "),
      })
      throw err
    }
    // Undo what we made in Stripe so nothing half-saved is left switched on.
    await Promise.allSettled([
      ...created.links.map((id) => turnOff(env, `link:${id}`)),
      ...created.prices.map((id) => turnOff(env, `price:${id}`)),
    ])
    throw err
  }

  // pricing.json is committed and points at the new Stripe objects: from here on the save succeeded.
  const unqueued = await queueRetirements(env, retire)
  return {
    data: edited,
    sha: commit.sha,
    commitUrl: commit.commitUrl,
    stripeChanges,
    ...(unqueued.length
      ? { warning: `These replaced Stripe links and prices couldn't be scheduled to turn off. After the next release, turn them off in Stripe by hand: ${unqueued.join(", ")}` }
      : {}),
  }
}

/** Writes to KV, trying three times. */
async function putWithRetry(env: Env, key: string, value: string): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await env.ADMIN_KV.put(key, value)
    } catch (err) {
      if (attempt === 3) throw err
      await sleep(1000 * attempt) // KV allows one write a second to the same key.
    }
  }
}

/** Queues replaced links and prices for the sweep. Never throws; returns the ones it couldn't queue. */
async function queueRetirements(env: Env, retire: string[]): Promise<string[]> {
  const items = [...new Set(retire)] // Plans can share a setup price.
  if (items.length === 0) return []
  const now = String(Date.now())
  // The flag goes first: without it the sweep never looks at the records.
  const [flag] = await Promise.allSettled([putWithRetry(env, RETIRE_PENDING_KEY, now)])
  const records = await Promise.allSettled(items.map((item) => putWithRetry(env, `${RETIRE_PREFIX}${item}`, now)))
  const unqueued = flag.status === "rejected" ? items : items.filter((_, i) => records[i]?.status === "rejected")
  if (unqueued.length) {
    const errors = [flag, ...records].flatMap((r) => (r.status === "rejected" ? [String(r.reason)] : []))
    console.error("Couldn't queue these to be turned off in Stripe:", unqueued.join(", "), errors)
  }
  return unqueued
}

/**
 * Stripe objects the deployed site still links to. This Worker and the site ship together, so the
 * pricing bundled here is what visitors see; a saved change isn't live until the next release.
 */
function usedByLiveSite(live: PricingData): Set<string> {
  return new Set(live.plans.flatMap((p) => [`link:${p.stripe.paymentLinkId}`, `price:${p.stripe.priceId}`, `price:${p.stripe.setupPriceId}`]))
}

/** On a retire record once a sweep has found the live site no longer uses the item. */
interface RetireMetadata {
  unusedSince?: number
}

/**
 * Turns off replaced payment links and prices once the live site has gone 15 minutes without using
 * them, so a visitor with the old page still open can check out. Runs on the 15-minute cron.
 */
export async function sweepRetired(env: Env): Promise<void> {
  if (!env.STRIPE_SECRET_KEY) return
  const pending = await env.ADMIN_KV.get(RETIRE_PENDING_KEY)
  if (!pending) return
  const list = await env.ADMIN_KV.list<RetireMetadata>({ prefix: RETIRE_PREFIX })
  if (list.keys.length === 0) {
    // A save sets the flag just before its records, and new records can take a minute to be listed.
    if (Date.now() - Number(pending) < RETIRE_AFTER_MS) return
    await env.ADMIN_KV.delete(RETIRE_PENDING_KEY)
    return
  }
  const live = usedByLiveSite(bundledPricing as PricingData)
  for (const key of list.keys) {
    const item = key.name.slice(RETIRE_PREFIX.length)
    const unusedSince = key.metadata?.unusedSince
    const now = Date.now()
    try {
      if (live.has(item)) {
        // Back in use after a rollback: the 15 minutes start over once the site stops using it again.
        if (unusedSince) await env.ADMIN_KV.put(key.name, String(now))
        continue
      }
      if (!unusedSince) {
        await env.ADMIN_KV.put(key.name, String(now), { metadata: { unusedSince: now } satisfies RetireMetadata })
        continue
      }
      if (now - unusedSince < RETIRE_AFTER_MS) continue
      await turnOff(env, item)
      await env.ADMIN_KV.delete(key.name)
    } catch (err) {
      console.error("Couldn't retire", key.name, err)
    }
  }
}

/** Payment links and prices still waiting to be turned off. */
export async function pendingRetirements(env: Env): Promise<number> {
  if (!(await env.ADMIN_KV.get(RETIRE_PENDING_KEY))) return 0
  return (await env.ADMIN_KV.list({ prefix: RETIRE_PREFIX })).keys.length
}
