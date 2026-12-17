import type { Metadata } from "next"
import Link from "next/link"
import { COMPANY } from "@/data/company"
import { CARE_PLANS, HOURLY_RATE, INCLUDED_IN_EVERY_PLAN, PRICING_PUBLISHED, ONE_TIME_BUILDS, PRICING_FAQ, formatUsd } from "@/data/pricing"
import { PricingIncluded } from "@/components/sections/pricing-included"
import { PricingPlans } from "@/components/sections/pricing-plans"

const FROM = formatUsd(Math.min(...CARE_PLANS.map((p) => p.monthly)))
const MOST_FREE = Math.max(...CARE_PLANS.map((p) => p.freeMonths))
const ANY_SETUP_FEE = CARE_PLANS.some((p) => p.setupFee > 0)

export const metadata: Metadata = {
  alternates: { canonical: "/pricing" },
  // Hidden while prices are being worked out; the Worker also 404s the page.
  ...(PRICING_PUBLISHED ? {} : { robots: { index: false, follow: false } }),
  title: "Pricing for websites, online stores and apps",
  description:
    `Custom websites, online stores and iOS and Android apps for San Diego small businesses and nonprofits. $0-down Care Plans from ${FROM} a month, or one-time builds.`,
}

const STEPS = [
  { title: "Pick a plan", body: "Choose the plan that fits, or get a quote first if you're not sure." },
  { title: "Secure checkout", body: "Start your plan through Stripe. Your card details never touch my site." },
  { title: "Kickoff call", body: "We talk through your business, your content and what you want built." },
  { title: "Build and launch", body: "I design and build it with you, then keep it fast, secure and up to date." },
] as const

/** /pricing — Care Plans, one-time builds and how buying works. */
export default function PricingPage() {
  return (
    <>
      {/* Intro + plans ---------------------------------------------------- */}
      <section className="shell pt-12 md:pt-20">
        <p className="enter eyebrow">Pricing</p>
        <h1 className="enter mt-4 max-w-4xl text-[clamp(2.5rem,6vw,4.5rem)]" style={{ ["--delay" as string]: "60ms" }}>
          Your website, built for <span className="serif-accent">$0&nbsp;down</span>.
        </h1>
        <p className="enter mt-6 max-w-2xl text-lg leading-relaxed text-ink-muted md:text-xl" style={{ ["--delay" as string]: "120ms" }}>
          I design and build it for free. A monthly Care Plan covers hosting, ongoing security updates, regular backups and changes, so you have
          one predictable bill and a developer who knows your project.{" "}
          {MOST_FREE > 0 && `Plans start with up to ${MOST_FREE} months free: you add a card at checkout and pay nothing until they end.`}
          {ANY_SETUP_FEE && " Some plans have a small setup fee."}
        </p>

        <PricingPlans />

        <p className="mt-6 text-sm text-ink-muted">
          Prices in USD. Extra work beyond your included hours is {formatUsd(HOURLY_RATE)}/hour, and bigger projects get a
          custom quote. Starting a plan means you agree to the{" "}
          <Link href="/terms" className="underline underline-offset-4 hover:text-ink">
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="underline underline-offset-4 hover:text-ink">
            Privacy Policy
          </Link>
          .
        </p>
      </section>

      {/* Everything included ---------------------------------------------- */}
      <section id="included" className="shell mt-24 scroll-mt-24">
        <p className="eyebrow">What&apos;s included</p>
        <h2 className="mt-4 text-3xl md:text-4xl">Everything that comes with your plan</h2>
        <p className="mt-4 max-w-2xl leading-relaxed text-ink-muted">
          The details that usually go unsaid, spelled out. {INCLUDED_IN_EVERY_PLAN} This is the work I do and look after
          for you, not a promise of rankings or traffic. Fees you pay to other companies, like your domain renewal, are
          in the questions below.
        </p>
        <PricingIncluded />
      </section>

      {/* One-time option -------------------------------------------------- */}
      <section className="shell mt-24">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="eyebrow">Prefer to own it outright?</p>
            <h2 className="mt-4 text-3xl md:text-4xl">One-time builds</h2>
            <p className="mt-4 leading-relaxed text-ink-muted">
              Pay for the build once, and keep it on a lighter Care Plan for hosting and updates, or take it in-house.
            </p>
          </div>
          <div className="lg:col-span-7">
            <div className="overflow-hidden rounded-[var(--radius-lg)] border border-line">
              <table className="w-full text-left text-sm md:text-base">
                <thead className="bg-surface text-ink-muted">
                  <tr>
                    <th scope="col" className="px-5 py-3 font-medium">
                      Project
                    </th>
                    <th scope="col" className="px-5 py-3 font-medium">
                      Build
                    </th>
                    <th scope="col" className="px-5 py-3 font-medium">
                      Optional Care Plan
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {ONE_TIME_BUILDS.map((b) => (
                    <tr key={b.name} className="border-t border-line">
                      <th scope="row" className="px-5 py-4 font-medium">
                        {b.name}
                      </th>
                      <td className="px-5 py-4">from {formatUsd(b.from)}</td>
                      <td className="px-5 py-4">{formatUsd(b.carePlan)}/month</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* How it works ----------------------------------------------------- */}
      <section className="shell mt-24">
        <p className="eyebrow">How it works</p>
        <ol className="mt-6 grid gap-px overflow-hidden rounded-[var(--radius-lg)] border border-line bg-line md:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="bg-bg p-6">
              <p className="font-mono text-sm text-ink-faint">{String(i + 1).padStart(2, "0")}</p>
              <h3 className="mt-3 text-lg">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* FAQ -------------------------------------------------------------- */}
      <section className="shell mt-24">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="eyebrow">Questions</p>
            <h2 className="mt-4 text-3xl md:text-4xl">The fine print, in plain words</h2>
          </div>
          <div className="divide-y divide-line border-y border-line lg:col-span-8">
            {PRICING_FAQ.map((item) => (
              <details key={item.q} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-medium">
                  {item.q}
                  <span aria-hidden="true" className="text-ink-faint transition-transform group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="mt-3 leading-relaxed text-ink-muted">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Closing CTA ------------------------------------------------------ */}
      <section className="shell mt-24">
        <div className="rounded-[var(--radius-xl)] border border-line bg-surface p-8 md:p-12">
          <h2 className="max-w-2xl text-3xl md:text-4xl">Not sure which plan fits?</h2>
          <p className="mt-4 max-w-2xl leading-relaxed text-ink-muted">
            Send me a few lines about your business and I&apos;ll recommend a plan and a fixed price. See what I&apos;ve built
            for local businesses on the <Link href="/work" className="underline underline-offset-4">work page</Link>.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href={`mailto:${COMPANY.email}?subject=${encodeURIComponent("Which plan fits me?")}`} className="btn btn-primary">
              Email {COMPANY.email}
            </a>
            <Link href="/work" className="btn btn-ghost">
              See my work
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}
