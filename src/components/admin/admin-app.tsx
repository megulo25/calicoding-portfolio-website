"use client"

import { useEffect, useState } from "react"
import { api, ApiError, type Me } from "./api"
import { ClientsTab } from "./clients-tab"
import { GapsTab } from "./gaps-tab"
import { OnboardingTab } from "./onboarding-tab"
import { PricingTab } from "./pricing-tab"
import { PromoTab } from "./promo-tab"
import { PulseTab } from "./pulse-tab"
import { reportIdFromLocation, ReportsTab } from "./reports-tab"

const TABS = [
  { id: "pulse", label: "Pulse" },
  { id: "reports", label: "Reports" },
  { id: "gaps", label: "Gaps" },
  { id: "promo", label: "Promo codes" },
  { id: "clients", label: "Clients" },
  { id: "onboarding", label: "Onboarding" },
  { id: "pricing", label: "Pricing" },
] as const

type TabId = (typeof TABS)[number]["id"]

function tabFromHash(): TabId {
  if (typeof window === "undefined") return "pulse"
  // "#gaps/<project>" or "#reports?report=<id>" opens a tab and points at one thing in it.
  const hash = window.location.hash.slice(1).split(/[/?]/)[0] ?? ""
  if (TABS.some((t) => t.id === hash)) return hash as TabId
  // Report emails link to /admin/?report=<id>, with no hash.
  return reportIdFromLocation() ? "reports" : "pulse"
}

export function AdminApp() {
  const [me, setMe] = useState<Me | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<TabId>("pulse")
  const [newReports, setNewReports] = useState(0)

  useEffect(() => {
    let alive = true
    api<Me>("/me").then(
      (data) => {
        if (!alive) return
        setMe(data)
        setTab(tabFromHash())
      },
      (err: unknown) => {
        if (!alive) return
        setError(
          err instanceof ApiError && err.status === 401
            ? "You're not signed in. Open meguloabebe.com/admin to sign in with your email."
            : err instanceof Error
              ? err.message
              : "Couldn't load the admin.",
        )
      },
    )
    return () => {
      alive = false
    }
  }, [])

  // Links like the Pulse cards' "Feature gaps" switch tabs through the hash.
  useEffect(() => {
    const onHash = () => setTab(tabFromHash())
    window.addEventListener("hashchange", onHash)
    return () => window.removeEventListener("hashchange", onHash)
  }, [])

  // Counts reports still marked "new" for the tab label; the Reports tab keeps it current once open.
  useEffect(() => {
    if (!me?.reportsConfigured) return
    let alive = true
    api<{ reports: Array<{ status: string }> }>("/reports?status=new").then(
      (data) => alive && setNewReports(data.reports.length),
      () => undefined,
    )
    return () => {
      alive = false
    }
  }, [me?.reportsConfigured])

  function choose(id: TabId) {
    setTab(id)
    // Leaving Reports drops ?report=<id> so a reload doesn't reopen it.
    window.history.replaceState(null, "", id === "reports" ? `${window.location.search}#${id}` : `${window.location.pathname}#${id}`)
  }

  return (
    <section className="shell pt-12 pb-8 md:pt-16">
      <p className="eyebrow">Admin</p>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-[clamp(2rem,4vw,3rem)]">Business</h1>
        {me && <p className="text-sm text-ink-muted">Signed in as {me.email}</p>}
      </div>

      {error && (
        <p role="alert" className="mt-8 rounded-[var(--radius-md)] border border-line bg-surface p-4">
          {error}
        </p>
      )}

      {me && (
        <>
          <div className="mt-6 space-y-2 text-sm">
            {!me.stripeConnected && (
              <Notice>Stripe isn&apos;t connected. Set the STRIPE_SECRET_KEY secret to use promo codes, clients and price changes.</Notice>
            )}
            {me.stripeConnected && me.stripeTestMode && (
              <Notice>Stripe is in test mode (sandbox). Codes and clients here aren&apos;t real.</Notice>
            )}
            {!me.githubConnected && (
              <Notice>GitHub isn&apos;t connected. Set the GITHUB_TOKEN secret to save pricing changes.</Notice>
            )}
          </div>

          <div role="tablist" aria-label="Admin sections" className="mt-8 flex gap-1 overflow-x-auto border-b border-line">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={tab === t.id}
                onClick={() => choose(t.id)}
                className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                  tab === t.id ? "border-ink text-ink" : "border-transparent text-ink-muted hover:text-ink"
                }`}
              >
                {t.label}
                {t.id === "reports" && newReports > 0 && (
                  <span className="ml-1.5 rounded-full bg-accent px-1.5 py-0.5 text-xs font-semibold text-accent-ink" aria-label={`${newReports} new`}>
                    {newReports}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="mt-8">
            {tab === "pulse" && <PulseTab />}
            {tab === "reports" && <ReportsTab configured={me.reportsConfigured} onNewCount={setNewReports} />}
            {tab === "gaps" && <GapsTab />}
            {tab === "promo" && <PromoTab />}
            {tab === "clients" && <ClientsTab />}
            {tab === "onboarding" && <OnboardingTab />}
            {tab === "pricing" && <PricingTab />}
          </div>
        </>
      )}
    </section>
  )
}

function Notice({ children }: { children: React.ReactNode }) {
  return <p className="rounded-[var(--radius-md)] border border-line bg-surface px-4 py-3 text-ink-muted">{children}</p>
}
