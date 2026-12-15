"use client"

import { Suspense, useId, useState } from "react"
import { useSearchParams } from "next/navigation"
import { COMPANY } from "@/data/company"
import { CARE_PLANS, PROMO_OFFER, formatUsd, type CarePlan } from "@/data/pricing"

/**
 * Promo codes are created in Stripe as single-use codes that expire (see
 * scripts/create-promo-code.mjs). This static site can't check a code against
 * Stripe, so here we only check its shape and carry it into the quote request.
 * Stripe enforces "valid, unused and unexpired" when the client pays.
 */
const PROMO_PATTERN = /^[A-Z0-9][A-Z0-9-]{3,23}$/

function normalizePromo(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "")
}

/** The plan's Stripe checkout, with the client's promo code filled in. */
function checkoutHref(plan: CarePlan, promo: string | null): string {
  return promo ? `${plan.stripe.paymentLinkUrl}?prefilled_promo_code=${encodeURIComponent(promo)}` : plan.stripe.paymentLinkUrl
}

function quoteHref(plan: CarePlan | null, promo: string | null): string {
  const subject = plan ? `Quote request: ${plan.name} Care Plan` : "Quote request"
  const lines = [
    "Hi Megulo,",
    "",
    plan ? `I'm interested in the ${plan.name} Care Plan (${formatUsd(plan.monthly)}/month).` : "I'd like a quote.",
    "",
    "About my business:",
    "What I'd like built:",
    "Best way and time to reach me:",
  ]
  if (promo) lines.push("", `Promo code: ${promo}`)
  return `mailto:${COMPANY.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join("\n"))}`
}

/**
 * Plans plus the promo field. A promo link like /pricing?promo=MEGULO-7KQ2-X9TB
 * applies the code on arrival. The Suspense fallback renders the same plans
 * without the URL code, so the prices are in the pre-rendered HTML.
 */
export function PricingPlans() {
  return (
    <Suspense fallback={<PlansWithPromo urlPromo={null} />}>
      <PlansFromUrl />
    </Suspense>
  )
}

function PlansFromUrl() {
  const code = normalizePromo(useSearchParams().get("promo") ?? "")
  return <PlansWithPromo urlPromo={PROMO_PATTERN.test(code) ? code : null} />
}

function PlansWithPromo({ urlPromo }: { urlPromo: string | null }) {
  const inputId = useId()
  const [draft, setDraft] = useState(urlPromo ?? "")
  // undefined = the visitor hasn't applied or removed a code; fall back to the URL's.
  const [chosen, setChosen] = useState<string | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const promo = chosen === undefined ? urlPromo : chosen

  function applyPromo(event: React.FormEvent) {
    event.preventDefault()
    const code = normalizePromo(draft)
    if (!PROMO_PATTERN.test(code)) {
      setChosen(null)
      setError("That doesn't look like a promo code. Check it and try again.")
      return
    }
    setError(null)
    setChosen(code)
    setDraft(code)
  }

  function removePromo() {
    setChosen(null)
    setDraft("")
    setError(null)
  }

  return (
    <>
      {/* Promo code ------------------------------------------------------- */}
      <div className="mt-10 rounded-[var(--radius-lg)] border border-line bg-surface p-5 md:p-6">
        {promo ? (
          <div className="flex flex-wrap items-center justify-between gap-4" role="status">
            <div>
              <p className="text-sm text-ink-muted">
                Promo code <span className="font-mono font-semibold text-ink">{promo}</span> added
              </p>
              <p className="mt-1 text-lg font-semibold text-positive">{PROMO_OFFER.headline}</p>
              <p className="mt-1 text-sm text-ink-muted">
                {PROMO_OFFER.detail} It&apos;s already filled in when you start your plan, and checked at checkout. Codes are single-use.
              </p>
            </div>
            <button type="button" onClick={removePromo} className="btn btn-ghost">
              Remove
            </button>
          </div>
        ) : (
          <form onSubmit={applyPromo} className="flex flex-wrap items-end gap-3" noValidate>
            <div className="min-w-[14rem] flex-1">
              <label htmlFor={inputId} className="text-sm font-medium">
                Have a promo code?
              </label>
              <input
                id={inputId}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value)
                  setError(null)
                }}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                placeholder="MEGULO-XXXX-XXXX"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${inputId}-error` : undefined}
                className="mt-2 w-full rounded-full border border-line bg-bg px-4 py-2.5 font-mono text-sm uppercase placeholder:normal-case placeholder:text-ink-faint focus:border-accent focus:outline-none"
              />
            </div>
            <button type="submit" className="btn btn-ghost" disabled={!draft.trim()}>
              Apply
            </button>
            {error && (
              <p id={`${inputId}-error`} className="w-full text-sm text-red-600 dark:text-red-400" role="alert">
                {error}
              </p>
            )}
          </form>
        )}
      </div>

      {/* Plans ------------------------------------------------------------ */}
      <div className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {CARE_PLANS.map((plan) => (
          <article
            key={plan.id}
            className={`flex flex-col rounded-[var(--radius-lg)] border bg-surface p-6 ${
              plan.featured ? "border-accent" : "border-line"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xl">{plan.name}</h2>
              {plan.featured && (
                <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-accent-ink">Popular</span>
              )}
            </div>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">{plan.summary}</p>

            <p className="mt-6">
              <span className="text-4xl font-semibold tracking-tight">{formatUsd(plan.monthly)}</span>
              <span className="text-ink-muted">/month</span>
            </p>
            {plan.freeMonths > 0 ? (
              <p className="mt-1 text-sm font-medium text-positive">
                First {plan.freeMonths} {plan.freeMonths === 1 ? "month" : "months"} free
              </p>
            ) : (
              promo && <p className="mt-1 text-sm font-medium text-positive">First month {formatUsd(0)} with your code</p>
            )}
            <p className="mt-2 text-sm text-ink-muted">
              {plan.setupFee > 0 ? `${formatUsd(plan.setupFee)} setup` : "$0 upfront"} ·{" "}
              {plan.freeMonths > 0 ? `then a ${plan.minimumMonths}-month minimum` : `${plan.minimumMonths}-month minimum`}
            </p>

            <ul className="mt-6 flex-1 space-y-2.5 text-sm">
              {plan.features.map((f) => (
                <li key={f} className="flex gap-2.5">
                  <span aria-hidden="true" className="text-positive">
                    ✓
                  </span>
                  <span>{f}</span>
                </li>
              ))}
              <li className="flex gap-2.5">
                <span aria-hidden="true" className="text-positive">
                  ✓
                </span>
                <span>
                  {plan.includedHours} {plan.includedHours === 1 ? "hour" : "hours"} of changes every month
                </span>
              </li>
            </ul>
            <a href="#included" className="mt-4 text-sm text-ink-muted underline underline-offset-4 hover:text-ink">
              See everything included
            </a>

            {plan.stripe.paymentLinkUrl ? (
              <>
                <a
                  href={checkoutHref(plan, promo)}
                  className={`btn mt-8 justify-center ${plan.featured ? "btn-primary" : "btn-ghost"}`}
                >
                  Start your plan
                </a>
                <a
                  href={quoteHref(plan, promo)}
                  className="mt-3 text-center text-sm text-ink-muted underline-offset-4 hover:text-ink hover:underline"
                >
                  Questions first? Get a quote
                </a>
              </>
            ) : (
              // A new plan has no checkout link until the admin saves it to Stripe.
              <a href={quoteHref(plan, promo)} className="btn btn-ghost mt-8 justify-center">
                Get a quote
              </a>
            )}
          </article>
        ))}
      </div>
    </>
  )
}
