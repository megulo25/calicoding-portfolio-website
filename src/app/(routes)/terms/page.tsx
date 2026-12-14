import type { Metadata } from "next"
import Link from "next/link"
import type { ReactNode } from "react"
import { COMPANY } from "@/data/company"
import { CARE_PLANS, HOURLY_RATE, PROMO_OFFER, formatUsd } from "@/data/pricing"

export const metadata: Metadata = {
  alternates: { canonical: "/terms" },
  title: "Terms of Service",
  description: `The terms for Care Plans and one-time projects with ${COMPANY.name}: minimum terms, cancellation, ownership, payment and support.`,
}

/** Update this whenever the terms change, and tell active clients. */
const EFFECTIVE_DATE = "December 14, 2026"

const planTerms = CARE_PLANS.map((p) => `${p.name} (${p.minimumMonths} months)`).join(", ")

const SECTIONS: { id: string; title: string; body: ReactNode }[] = [
  {
    id: "agreement",
    title: "1. Agreement",
    body: (
      <>
        <p>
          These terms are an agreement between you (the client) and {COMPANY.name}, a sole proprietor based in{" "}
          {COMPANY.location} (&ldquo;I&rdquo;, &ldquo;me&rdquo;). They apply when you start a Care Plan at checkout,
          sign a quote, or pay an invoice for a one-time project.
        </p>
        <p>
          If a signed proposal or quote says something different from these terms, the proposal wins for that project.
        </p>
      </>
    ),
  },
  {
    id: "services",
    title: "2. What a Care Plan includes",
    body: (
      <>
        <p>
          A Care Plan covers the design and build of the project described on the{" "}
          <Link href="/pricing">pricing page</Link> and in our kickoff notes, plus ongoing hosting, security updates,
          monitoring and the number of hours of changes each month listed for your plan.
        </p>
        <p>
          Unused hours don&apos;t roll over to the next month. Work beyond your included hours is billed at{" "}
          {formatUsd(HOURLY_RATE)} an hour, and I&apos;ll always tell you the estimate before starting. New features
          that go beyond the original scope are quoted separately.
        </p>
      </>
    ),
  },
  {
    id: "term",
    title: "3. Minimum term",
    body: (
      <>
        <p>
          Because the build itself is free, each Care Plan has a minimum term that starts on the day of your first
          payment: {planTerms}.
        </p>
        <p>
          After the minimum term, your plan continues month to month at the same price until you cancel. You can also
          switch to a hosting-only plan ({formatUsd(49)} a month for a website, {formatUsd(149)} for an app), which
          keeps your project online and secure without included changes.
        </p>
      </>
    ),
  },
  {
    id: "cancellation",
    title: "4. Cancelling",
    body: (
      <>
        <p>
          <strong>After the minimum term:</strong> cancel any time by emailing me with 30 days&apos; notice. Your plan
          ends at the end of the billing period after that notice.
        </p>
        <p>
          <strong>During the minimum term:</strong> you can cancel by paying the months remaining in your minimum term
          (the &ldquo;buyout&rdquo;). The buyout also transfers full ownership of the code to you.
        </p>
        <p>
          Cancellation is handled by email rather than in the billing portal, so I can hand over your files, accounts
          and code properly.
        </p>
      </>
    ),
  },
  {
    id: "payment",
    title: "5. Payment",
    body: (
      <>
        <p>
          Plans are billed monthly in advance through Stripe, starting on the day you check out. Any setup fee is
          charged with the first payment and is non-refundable once work has started. You can update your card and
          download invoices at any time through the billing portal link in your receipts.
        </p>
        <p>
          If a payment fails, Stripe will retry it and I&apos;ll contact you. If it still hasn&apos;t been paid after
          14 days, I may pause updates and support, and after 30 days I may take the project offline until the account
          is current. Your data is kept safe during that time.
        </p>
        <p>
          Prices for an active plan won&apos;t change during your minimum term. After that, I&apos;ll give you at
          least 30 days&apos; notice of any price change.
        </p>
      </>
    ),
  },
  {
    id: "promo-codes",
    title: "6. Promo codes",
    body: (
      <p>
        A promo code gives the discount stated with it (currently: {PROMO_OFFER.headline.toLowerCase()} of a Care Plan,
        not including setup fees). Codes are single-use, expire on the date given, can&apos;t be exchanged for cash
        and don&apos;t shorten the minimum term. The discounted month still counts toward it.
      </p>
    ),
  },
  {
    id: "third-party",
    title: "7. Third-party costs",
    body: (
      <p>
        Some costs are paid directly by you to other companies, not to me: your domain renewal, Apple&apos;s
        $99-a-year developer fee, Google Play&apos;s one-time fee, card processing fees on sales you make, and any
        paid services you choose to add (such as text messaging above a small included allowance). I&apos;ll tell you
        about these before you need them.
      </p>
    ),
  },
  {
    id: "ownership",
    title: "8. Ownership",
    body: (
      <>
        <p>
          <strong>Yours from day one:</strong> your business name, logo, text, photos and other content you give me;
          your domain; and your accounts with Google, Stripe, Apple, Google Play and similar services, which are set up
          in your name.
        </p>
        <p>
          <strong>The code:</strong> during the minimum term, you have a license to use the website or app I build for
          you. Ownership of the code transfers to you when the minimum term is complete or you pay the buyout. On a
          one-time project, it transfers when the final invoice is paid.
        </p>
        <p>
          I keep the right to reuse general techniques, tools and code that aren&apos;t specific to your business, and
          to show the finished project in my portfolio unless you ask me not to.
        </p>
      </>
    ),
  },
  {
    id: "your-part",
    title: "9. Your part",
    body: (
      <p>
        You agree to send content and feedback in reasonable time, to have the rights to everything you give me to
        publish, and to use the website or app lawfully. Delays in content or feedback can move the launch date, but
        they don&apos;t pause billing.
      </p>
    ),
  },
  {
    id: "availability",
    title: "10. Availability and support",
    body: (
      <p>
        I aim to reply to support requests within one business day and to fix anything that stops your site or app
        from working as quickly as I can. Hosting relies on third-party providers, so I can&apos;t promise it will
        never go down, but I monitor it and keep backups.
      </p>
    ),
  },
  {
    id: "liability",
    title: "11. Warranties and liability",
    body: (
      <>
        <p>
          I&apos;ll do the work with professional care. Apart from that, the services are provided &ldquo;as is&rdquo;
          and I don&apos;t promise any particular business result, ranking or revenue.
        </p>
        <p>
          To the extent the law allows, I&apos;m not liable for indirect or consequential losses such as lost profits
          or data, and my total liability for any claim is limited to the amount you paid me in the three months before
          it arose.
        </p>
      </>
    ),
  },
  {
    id: "changes",
    title: "12. Changes and governing law",
    body: (
      <>
        <p>
          I may update these terms. If a change affects an active plan, I&apos;ll email you at least 30 days before it
          takes effect. The version in place when you checked out applies until then.
        </p>
        <p>
          These terms are governed by the laws of the State of California. We&apos;ll try to resolve any disagreement
          by talking first. If that doesn&apos;t work, it will be handled in the courts of San Diego County,
          California.
        </p>
      </>
    ),
  },
  {
    id: "contact",
    title: "13. Contact",
    body: (
      <p>
        Questions about these terms, or want to cancel? Email{" "}
        <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>.
      </p>
    ),
  },
]

/** /terms — Terms of Service for Care Plans and one-time projects. */
export default function TermsPage() {
  return (
    <section className="shell pt-12 md:pt-20">
      <div className="grid gap-12 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <p className="enter eyebrow">Legal</p>
          <h1 className="enter mt-4 text-[clamp(2.25rem,5vw,3.5rem)]" style={{ ["--delay" as string]: "60ms" }}>
            Terms of Service
          </h1>
          <p className="enter mt-4 text-ink-muted" style={{ ["--delay" as string]: "120ms" }}>
            Effective {EFFECTIVE_DATE}
          </p>
          <nav aria-label="On this page" className="mt-8 hidden lg:block">
            <ol className="space-y-2 text-sm text-ink-muted">
              {SECTIONS.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="hover:text-ink">
                    {s.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </div>

        <div className="max-w-2xl lg:col-span-8">
          <p className="text-lg leading-relaxed text-ink-muted">
            Plain-language terms for working with me. The short version: the build is free, you pay monthly for a
            minimum term, you own your accounts from day one, and the code becomes yours when the term ends.
          </p>
          {SECTIONS.map((s) => (
            <div key={s.id} id={s.id} className="mt-12 scroll-mt-24">
              <h2 className="text-2xl">{s.title}</h2>
              <div className="mt-4 space-y-4 leading-relaxed text-ink-muted [&_a]:text-ink [&_a]:underline [&_a]:underline-offset-4 [&_strong]:font-semibold [&_strong]:text-ink">
                {s.body}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
