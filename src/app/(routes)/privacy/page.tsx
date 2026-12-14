import type { Metadata } from "next"
import Link from "next/link"
import { COMPANY } from "@/data/company"
import { LegalPage, type LegalSection } from "@/components/sections/legal-page"

export const metadata: Metadata = {
  alternates: { canonical: "/privacy" },
  title: "Privacy Policy",
  description: `How ${COMPANY.name} handles your information: no tracking on this site, payments through Stripe, and your data never sold.`,
}

/**
 * Update this whenever the policy changes. If you add analytics, cookies, a
 * form or a new service to the site, update "This website" and "Services I
 * use" to match before deploying.
 */
const EFFECTIVE_DATE = "December 14, 2026"

const mail = <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>

const SECTIONS: LegalSection[] = [
  {
    id: "who",
    title: "1. Who I am",
    body: (
      <p>
        This policy covers {COMPANY.url.replace("https://", "")} and the services I provide as {COMPANY.name}, a sole
        proprietor based in {COMPANY.location}. When this policy says &ldquo;I&rdquo; or &ldquo;me&rdquo;, it means me.
        You can reach me at {mail}.
      </p>
    ),
  },
  {
    id: "website",
    title: "2. This website",
    body: (
      <>
        <p>
          This site has no analytics, advertising trackers or tracking cookies, and it doesn&apos;t ask you to sign in.
          Fonts, images and videos are served from this site, not from third parties.
        </p>
        <p>
          If you choose dark mode, that preference is saved in your own browser&apos;s local storage so the site
          remembers it. It never leaves your device.
        </p>
        <p>
          Like any website, the hosting provider (GitHub Pages) receives basic technical information when your browser
          loads a page, such as your IP address, browser type and the page requested, and may keep it in short-term
          security logs. I don&apos;t have access to those logs.
        </p>
      </>
    ),
  },
  {
    id: "collect",
    title: "3. Information you give me",
    body: (
      <>
        <p>I only collect what you choose to send me:</p>
        <ul>
          <li>
            <strong>When you email me</strong> or request a quote: your name, email address and whatever you include
            about your business or project, plus any promo code.
          </li>
          <li>
            <strong>When you start a plan:</strong> your name, email, phone number and billing address, your agreement
            to the <Link href="/terms">Terms of Service</Link>, and any promo code used. Your card or bank details go
            straight to Stripe. I only ever see the card brand and last four digits.
          </li>
          <li>
            <strong>While we work together:</strong> the content, logins and business details you share so I can build
            and run your website or app.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "use",
    title: "4. How I use it",
    body: (
      <>
        <p>I use your information only to:</p>
        <ul>
          <li>reply to you and prepare quotes</li>
          <li>build, host and support your project</li>
          <li>bill you, apply promo codes and keep records for taxes</li>
          <li>send you notices about your plan, such as changes to these policies or prices</li>
        </ul>
        <p>
          I don&apos;t send marketing newsletters, and I never sell or rent your information or share it for
          advertising.
        </p>
      </>
    ),
  },
  {
    id: "services",
    title: "5. Services I use",
    body: (
      <>
        <p>A few trusted companies handle information on my behalf, only as needed to run my business:</p>
        <ul>
          <li>
            <strong>Stripe</strong> processes payments and stores billing details. See{" "}
            <a href="https://stripe.com/privacy" target="_blank" rel="noopener noreferrer">
              Stripe&apos;s privacy policy
            </a>
            .
          </li>
          <li>
            <strong>My email and document providers</strong> (such as Gmail and Google Drive) for messages and files.
          </li>
          <li>
            <strong>GitHub</strong> hosts this website.
          </li>
          <li>
            <strong>Hosting and cloud providers</strong> for client projects, such as Amazon Web Services, which store
            your project&apos;s data.
          </li>
        </ul>
        <p>
          I may also share information if the law requires it, or to protect my rights in a dispute about payment.
        </p>
      </>
    ),
  },
  {
    id: "client-data",
    title: "6. Your customers' data",
    body: (
      <p>
        If the website or app I build for you collects information from your own customers (for example, orders or
        sign-ups), that information belongs to you. I handle it only to build, host and support your project, as you
        direct, and I don&apos;t use it for anything else. Your own privacy policy should tell your customers how you
        use it, and I&apos;m happy to help you write one.
      </p>
    ),
  },
  {
    id: "retention",
    title: "7. How long I keep it",
    body: (
      <p>
        I keep project information while we work together and for up to a year after, so I can help if something
        comes up. Payment and invoice records are kept for seven years, as tax law requires. Emails that don&apos;t
        lead to a project are deleted within two years. You can ask me to delete your information sooner, except for
        records I&apos;m required to keep.
      </p>
    ),
  },
  {
    id: "security",
    title: "8. Security",
    body: (
      <p>
        I protect the accounts that hold your information with strong, unique passwords and two-factor authentication
        where it&apos;s offered, store client logins securely rather than in email, and use encrypted connections. No system is perfectly secure, but if
        I ever learn of a breach that affects your information, I&apos;ll tell you promptly.
      </p>
    ),
  },
  {
    id: "rights",
    title: "9. Your choices and rights",
    body: (
      <>
        <p>
          You can ask me at any time to see the information I have about you, correct it, or delete it. California
          residents have these rights under the California Consumer Privacy Act, and I extend them to everyone. Email{" "}
          {mail} and I&apos;ll respond within 30 days. I won&apos;t treat you differently for asking.
        </p>
        <p>You can update your payment details or download invoices yourself through the Stripe billing portal.</p>
      </>
    ),
  },
  {
    id: "children",
    title: "10. Children",
    body: (
      <p>
        My services are for businesses and adults. I don&apos;t knowingly collect information from anyone under 16.
      </p>
    ),
  },
  {
    id: "changes",
    title: "11. Changes",
    body: (
      <p>
        If I change this policy, I&apos;ll update the date at the top. If a change affects how I use information from
        active clients, I&apos;ll email them before it takes effect.
      </p>
    ),
  },
  {
    id: "contact",
    title: "12. Contact",
    body: <p>Questions or requests about your information? Email {mail}.</p>,
  },
]

/** /privacy — Privacy Policy for the website and client services. */
export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      effectiveDate={EFFECTIVE_DATE}
      summary="The short version: this site doesn't track you, I only collect what you send me or enter at checkout, payments are handled by Stripe, and I never sell your information."
      sections={SECTIONS}
    />
  )
}
