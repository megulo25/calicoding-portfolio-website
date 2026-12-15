import type { Metadata } from "next"
import { COMPANY } from "@/data/company"
import { LegalPage, type LegalSection } from "@/components/sections/legal-page"

export const metadata: Metadata = {
  alternates: { canonical: "/tabata/privacy" },
  title: "Tabata Privacy Policy",
  description: `Privacy policy for the Tabata interval timer app by ${COMPANY.name}: no accounts, no analytics, no ads, and no personal data collected.`,
}

/**
 * Privacy policy for the Tabata app (com.megulo25.Tabata) on Google Play and
 * the App Store. Play Console's privacy policy URL points here. Google checks
 * that this page names the app and the developer exactly as the store listing
 * does, so keep "Tabata" and the developer name in the first section.
 * Source text lives in megulo25/tabata docs/privacy-policy.md.
 */
const EFFECTIVE_DATE = "December 15, 2026"

const mail = <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>

const SECTIONS: LegalSection[] = [
  {
    id: "who",
    title: "1. Who this covers",
    body: (
      <p>
        This privacy policy applies to the <strong>Tabata</strong> interval timer app (Android package{" "}
        <code>com.megulo25.Tabata</code>, iOS bundle <code>com.megulo25.Tabata</code>), developed and published by{" "}
        <strong>{COMPANY.name}</strong> (&ldquo;the developer&rdquo;, &ldquo;I&rdquo;) on Google Play and the Apple App
        Store. {COMPANY.name} is an individual developer based in {COMPANY.location}, and can be reached at {mail}.
      </p>
    ),
  },
  {
    id: "summary",
    title: "2. Summary",
    body: (
      <p>
        Tabata does not collect, transmit, sell or share any personal data. There are no accounts, no analytics, no
        advertising and no third-party tracking SDKs.
      </p>
    ),
  },
  {
    id: "device",
    title: "3. Data stored on your device",
    body: (
      <>
        <p>Tabata stores the following only on your device, so the app can work:</p>
        <ul>
          <li>the workouts you create (names, exercises, durations, rounds);</li>
          <li>your workout history (date, workout name, duration, completion);</li>
          <li>your app settings (sounds, voice cues, theme and similar preferences).</li>
        </ul>
        <p>
          This data never leaves your device through the app. You can delete all of it at any time in{" "}
          <strong>Settings → Reset all data</strong>, or by uninstalling the app. If your device&apos;s own backup
          service (such as iCloud or Google backup) is turned on, the operating system may include this data in your
          device backup; that is governed by Apple&apos;s or Google&apos;s privacy policy, not by Tabata.
        </p>
      </>
    ),
  },
  {
    id: "permissions",
    title: "4. Permissions",
    body: (
      <>
        <ul>
          <li>
            <strong>Notifications</strong> (optional): used only to show the running timer and interval cues while a
            workout is in progress.
          </li>
          <li>
            <strong>Foreground service / Live Activity</strong>: used only while a workout is running, so the timer and
            its audio cues keep going with the screen off.
          </li>
        </ul>
        <p>None of these permissions are used to collect data.</p>
      </>
    ),
  },
  {
    id: "children",
    title: "5. Children",
    body: (
      <p>
        Tabata is not directed at children under 13 and does not knowingly collect any information from anyone,
        including children.
      </p>
    ),
  },
  {
    id: "changes",
    title: "6. Changes to this policy",
    body: <p>If this policy changes, the updated version will be posted at this address with a new effective date.</p>,
  },
  {
    id: "contact",
    title: "7. Contact",
    body: (
      <p>
        Questions about this policy or about Tabata can be sent to the developer, {COMPANY.name}, at {mail}.
      </p>
    ),
  },
]

/** /tabata/privacy — Privacy Policy for the Tabata app. */
export default function TabataPrivacyPage() {
  return (
    <LegalPage
      title="Tabata Privacy Policy"
      effectiveDate={EFFECTIVE_DATE}
      summary={`The short version: Tabata, the interval timer app by ${COMPANY.name}, keeps your workouts on your device and collects no personal data. No accounts, no analytics, no ads.`}
      sections={SECTIONS}
    />
  )
}
