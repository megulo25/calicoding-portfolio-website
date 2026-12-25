"use client"

import { useEffect, useState } from "react"
import { stripeOutOfSync, type CarePlan, type PricingData } from "@/data/pricing-types"
import { api, type PricingResponse, type SaveResponse } from "./api"

const INPUT =
  "mt-1.5 w-full rounded-[var(--radius-md)] border border-line bg-bg px-3 py-2 text-sm font-normal focus:border-accent focus:outline-none"

export function PricingTab() {
  const [loaded, setLoaded] = useState<PricingResponse | null>(null)
  const [draft, setDraft] = useState<PricingData | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<SaveResponse | null>(null)

  useEffect(() => {
    let alive = true
    api<PricingResponse>("/pricing").then(
      (d) => {
        if (!alive) return
        setLoaded(d)
        setDraft(structuredClone(d.data))
      },
      (e: unknown) => alive && setError(e instanceof Error ? e.message : "Couldn't load pricing."),
    )
    return () => {
      alive = false
    }
  }, [])

  if (!draft || !loaded) {
    return error ? (
      <p role="alert" className="text-sm text-red-600 dark:text-red-400">
        {error}
      </p>
    ) : (
      <p className="text-sm text-ink-muted">Loading…</p>
    )
  }

  const dirty = JSON.stringify(draft) !== JSON.stringify(loaded.data)
  const unsynced = loaded.data.plans.filter(stripeOutOfSync).map((p) => p.name)

  function update(fn: (d: PricingData) => void) {
    setDraft((d) => {
      if (!d) return d
      const next = structuredClone(d)
      fn(next)
      return next
    })
    setSaved(null)
  }

  function updatePlan(id: CarePlan["id"], fn: (p: CarePlan) => void) {
    update((d) => {
      const plan = d.plans.find((p) => p.id === id)
      if (plan) fn(plan)
    })
  }

  async function save() {
    if (!draft || !loaded) return
    const priceChange = draft.plans.some((p) => {
      const before = loaded.data.plans.find((b) => b.id === p.id)
      return before && (before.monthly !== p.monthly || before.setupFee !== p.setupFee || before.freeMonths !== p.freeMonths)
    })
    const msg = unsynced.length
      ? `Save and publish? ${unsynced.join(", ")} get new Stripe prices and checkout links to match this page. This goes live with the next release; old links keep working until then and stop within an hour after it. Existing clients keep what they pay now.`
      : priceChange
      ? "Save and publish? Changed prices get new Stripe checkout links. This goes live with the next release; old links keep working until then and stop within an hour after it. Existing clients keep what they pay now."
      : "Save and publish these changes? They go live with the next release."
    const visibilityMsg =
      draft.published !== loaded.data.published
        ? draft.published
          ? " The pricing page will be visible to the public."
          : " The pricing page will be hidden from the public."
        : ""
    if (!window.confirm(msg + visibilityMsg)) return
    setBusy(true)
    setError(null)
    try {
      const result = await api<SaveResponse>("/pricing", { method: "PUT", body: { data: draft, sha: loaded.sha } })
      setLoaded({ data: result.data, sha: result.sha })
      setDraft(structuredClone(result.data))
      setSaved(result)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-12 pb-24">
      <section className="rounded-[var(--radius-lg)] border border-line bg-surface p-5">
        <label className="flex items-center justify-between gap-4">
          <span>
            <span className="block text-xl">Show the pricing page to the public</span>
            <span className="mt-1 block text-sm font-normal text-ink-muted">
              {draft.published
                ? "On: /pricing is live, linked from the header, footer and terms, and listed in the sitemap."
                : "Off: /pricing shows the 404 page, nothing links to it and it's left out of the sitemap."}{" "}
              After Save and publish, a change takes effect with the next release.
            </span>
          </span>
          <input
            type="checkbox"
            role="switch"
            className="peer sr-only"
            checked={draft.published}
            onChange={(e) => update((d) => (d.published = e.target.checked))}
          />
          <span
            aria-hidden="true"
            className="relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border border-line bg-bg transition-colors peer-checked:border-accent peer-checked:bg-accent peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent after:absolute after:left-1 after:h-5 after:w-5 after:rounded-full after:bg-ink-muted after:transition-transform peer-checked:after:translate-x-5 peer-checked:after:bg-bg"
          />
        </label>
      </section>

      <section>
        <h2 className="text-xl">Care Plans</h2>
        <p className="mt-2 text-sm text-ink-muted">
          Changing a monthly price, setup fee or free months creates a new Stripe price and checkout link. Clients
          already subscribed keep their current price. Free months are a Stripe trial: the card is saved at checkout
          and first charged when they end.
        </p>
        {unsynced.length > 0 && (
          <p role="status" className="mt-3 rounded-[var(--radius-md)] border border-accent bg-surface p-3 text-sm">
            Stripe doesn&apos;t match {unsynced.join(", ")} yet. Press Save and publish to create the Stripe prices and
            checkout links for these plans.
          </p>
        )}
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          {draft.plans.map((plan) => (
            <fieldset key={plan.id} className="rounded-[var(--radius-lg)] border border-line bg-surface p-5">
              <legend className="sr-only">{plan.name}</legend>
              <div className="grid grid-cols-2 gap-3">
                <label className="col-span-2 block text-sm font-medium">
                  Name
                  <input className={INPUT} value={plan.name} maxLength={40} onChange={(e) => updatePlan(plan.id, (p) => (p.name = e.target.value))} />
                </label>
                <label className="col-span-2 block text-sm font-medium">
                  Summary
                  <input className={INPUT} value={plan.summary} maxLength={120} onChange={(e) => updatePlan(plan.id, (p) => (p.summary = e.target.value))} />
                </label>
                <NumberField label="Monthly ($)" value={plan.monthly} onChange={(v) => updatePlan(plan.id, (p) => (p.monthly = v))} />
                <NumberField label="Setup fee ($)" value={plan.setupFee} onChange={(v) => updatePlan(plan.id, (p) => (p.setupFee = v))} />
                <NumberField label="Minimum term (months)" value={plan.minimumMonths} onChange={(v) => updatePlan(plan.id, (p) => (p.minimumMonths = v))} />
                <NumberField label="Free months at the start" value={plan.freeMonths} onChange={(v) => updatePlan(plan.id, (p) => (p.freeMonths = v))} />
                <NumberField label="Included hours" value={plan.includedHours} onChange={(v) => updatePlan(plan.id, (p) => (p.includedHours = v))} />
                <label className="col-span-2 block text-sm font-medium">
                  Features (one per line)
                  <textarea
                    className={`${INPUT} min-h-32`}
                    value={plan.features.join("\n")}
                    onChange={(e) => updatePlan(plan.id, (p) => (p.features = e.target.value.split("\n")))}
                    onBlur={() => updatePlan(plan.id, (p) => (p.features = p.features.map((f) => f.trim()).filter(Boolean)))}
                  />
                </label>
                <label className="col-span-2 flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={plan.featured}
                    onChange={(e) => updatePlan(plan.id, (p) => (p.featured = e.target.checked))}
                  />
                  Highlight as most popular
                </label>
              </div>
            </fieldset>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-xl">One-time builds</h2>
        <div className="mt-5 grid gap-5 md:grid-cols-3">
          {draft.oneTimeBuilds.map((b, i) => (
            <fieldset key={i} className="grid gap-3 rounded-[var(--radius-lg)] border border-line bg-surface p-5">
              <label className="block text-sm font-medium">
                Name
                <input className={INPUT} value={b.name} maxLength={40} onChange={(e) => update((d) => (d.oneTimeBuilds[i]!.name = e.target.value))} />
              </label>
              <NumberField label="Starting at ($)" value={b.from} onChange={(v) => update((d) => (d.oneTimeBuilds[i]!.from = v))} />
              <NumberField label="Care Plan after ($/mo)" value={b.carePlan} onChange={(v) => update((d) => (d.oneTimeBuilds[i]!.carePlan = v))} />
            </fieldset>
          ))}
        </div>
      </section>

      <section className="grid gap-5 md:grid-cols-2">
        <fieldset className="grid grid-cols-2 gap-3 rounded-[var(--radius-lg)] border border-line bg-surface p-5">
          <legend className="sr-only">Other rates</legend>
          <h2 className="col-span-2 text-xl">Other rates</h2>
          <NumberField label="Hourly rate ($)" value={draft.hourlyRate} onChange={(v) => update((d) => (d.hourlyRate = v))} />
          <span />
          <NumberField label="Website hosting only ($/mo)" value={draft.hostingOnly.website} onChange={(v) => update((d) => (d.hostingOnly.website = v))} />
          <NumberField label="App hosting only ($/mo)" value={draft.hostingOnly.app} onChange={(v) => update((d) => (d.hostingOnly.app = v))} />
        </fieldset>
        <fieldset className="grid gap-3 rounded-[var(--radius-lg)] border border-line bg-surface p-5">
          <legend className="sr-only">Promo offer</legend>
          <h2 className="text-xl">Promo offer</h2>
          <label className="block text-sm font-medium">
            Headline
            <input className={INPUT} value={draft.promo.headline} maxLength={40} onChange={(e) => update((d) => (d.promo.headline = e.target.value))} />
          </label>
          <label className="block text-sm font-medium">
            Detail
            <input className={INPUT} value={draft.promo.detail} maxLength={160} onChange={(e) => update((d) => (d.promo.detail = e.target.value))} />
          </label>
          <NumberField label="New codes last (days)" value={draft.promo.validDays} onChange={(v) => update((d) => (d.promo.validDays = v))} />
        </fieldset>
      </section>

      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center gap-4 border-t border-line bg-bg/95 px-4 py-4 backdrop-blur">
        <button type="button" className="btn btn-primary" disabled={(!dirty && unsynced.length === 0) || busy} onClick={save}>
          {busy ? "Saving…" : "Save and publish"}
        </button>
        <button type="button" className="btn btn-ghost" disabled={!dirty || busy} onClick={() => update((d) => Object.assign(d, structuredClone(loaded.data)))}>
          Undo changes
        </button>
        {error && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
        {saved && (
          <div role="status" className="text-sm">
            <p>
              Saved.{" "}
              <a href={saved.commitUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                See the commit
              </a>
              . Visitors see this after the next release.
            </p>
            {saved.warning && (
              <p role="alert" className="mt-1 break-words text-red-600 dark:text-red-400">
                {saved.warning}
              </p>
            )}
            {saved.stripeChanges.length > 0 && (
              <ul className="mt-1 list-disc pl-5 text-ink-muted">
                {saved.stripeChanges.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <input
        type="number"
        min={0}
        step={1}
        inputMode="numeric"
        className={INPUT}
        value={Number.isFinite(value) ? value : ""}
        onChange={(e) => onChange(e.target.value === "" ? Number.NaN : Number(e.target.value))}
      />
    </label>
  )
}
