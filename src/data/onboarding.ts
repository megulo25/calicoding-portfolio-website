/**
 * Client onboarding checklists: what Megulo needs from a new client, by kind
 * of project. Shared by the Worker (which copies a template into each new
 * client) and the admin page (labels and types).
 *
 * Access is always granted by inviting Megulo's email address. The checklist
 * records that something was received, never the password or key itself.
 */

export type ProjectKind = "website" | "mobile" | "both"
export type SectionId = "basics" | "website" | "mobile" | "both"
export type ItemStatus = "needed" | "asked" | "received" | "na"

export interface ChecklistItem {
  id: string
  section: SectionId
  label: string
  status: ItemStatus
  /** Unix seconds when it was first marked asked, or null. */
  askedAt: number | null
  /** Unix seconds when it was marked received, or null. */
  receivedAt: number | null
  note: string
}

export interface OnboardingClient {
  id: string
  name: string
  /** Who to talk to, in Megulo's own words (name, phone or email). */
  contact: string
  kind: ProjectKind
  notes: string
  createdAt: number
  updatedAt: number
  items: ChecklistItem[]
}

export interface OnboardingSummary {
  id: string
  name: string
  kind: ProjectKind
  total: number
  received: number
  asked: number
  needed: number
  /** Unix seconds of the oldest item still marked asked, or null. */
  oldestAskedAt: number | null
  updatedAt: number
}

export const KIND_LABEL: Record<ProjectKind, string> = {
  website: "Website",
  mobile: "Mobile app",
  both: "Website + app",
}

export const SECTION_LABEL: Record<SectionId, string> = {
  basics: "Basics",
  website: "Website",
  mobile: "Mobile app",
  both: "Website and app together",
}

export const STATUS_LABEL: Record<ItemStatus, string> = {
  needed: "Needed",
  asked: "Asked",
  received: "Received",
  na: "Not needed",
}

/** Which sections a kind of project gets, in order. */
export const SECTIONS_FOR: Record<ProjectKind, SectionId[]> = {
  website: ["basics", "website"],
  mobile: ["basics", "mobile"],
  both: ["basics", "website", "mobile", "both"],
}

export const TEMPLATE: Record<SectionId, string[]> = {
  basics: [
    "Main contact, plus who approves designs and who pays",
    "Business legal name, address and a one-line description",
    "Goals, target launch date and must-have features",
    "Signed agreement and deposit, or Care Plan signup",
    "Logo files (SVG or large PNG), brand colors and fonts",
    "Photos of products, storefront or team, and who owns the rights",
    "Page text: about, services or menu, hours, FAQs (or OK for me to draft it)",
    "Two or three sites or apps they like",
    "Brand video: do they want one? If so, shoot date, locations, the property owner's OK for drone footage, and signed releases for anyone on camera",
    "Social media links",
    "Online payments: Stripe account in the business's name, with me invited as a team member",
    "Which email address receives orders and contact form messages",
    "Privacy policy and terms: their own, or OK for me to draft for their review",
  ],
  website: [
    "Domain: who owns it and where; invite to the registrar or DNS, or a new domain in their name",
    "Current site access if replacing one (Squarespace, WordPress), as a contributor invite",
    "Business email on the domain, so mail records stay intact when DNS moves",
    "List of pages they expect",
    "For a store: product spreadsheet (name, price, description, category, photo, stock), shipping or pickup rules, sales tax",
    "Google Business Profile manager access, and Search Console or Analytics if they have them",
    "Booking, ordering or other tools the site has to link to",
  ],
  mobile: [
    "Apple Developer Program in the business's name ($99 a year; D-U-N-S number for an organization), with me invited as Admin or App Manager",
    "Google Play Console account in the business's name ($25 once), with me invited with release rights (an organization account avoids the 14-day closed test)",
    "App name, subtitle, short and full description, keywords",
    "App icon (1024 by 1024 PNG) or OK for me to design it",
    "Approval of the store screenshots",
    "Support web address and privacy policy web address",
    "Answers for Apple's App Privacy and Google's Data safety forms",
    "Demo login for Apple's review, if the app has sign-in",
    "Push notifications: what gets sent and who sends it",
    "Tester emails for TestFlight and Play internal testing",
    "Backend accounts in their name (Firebase, Supabase), with me invited",
  ],
  both: [
    "One product or menu list that feeds both",
    "Privacy policy and support page hosted on the website, used by both stores",
    "App Store and Play badges on the site, and app links that open the app from the site",
    "One login across site and app, if customers have accounts",
  ],
}

export function summarize(client: OnboardingClient): OnboardingSummary {
  const live = client.items.filter((i) => i.status !== "na")
  const asked = live.filter((i) => i.status === "asked")
  const askedTimes = asked.map((i) => i.askedAt).filter((t): t is number => t !== null)
  return {
    id: client.id,
    name: client.name,
    kind: client.kind,
    total: live.length,
    received: live.filter((i) => i.status === "received").length,
    asked: asked.length,
    needed: live.filter((i) => i.status === "needed").length,
    oldestAskedAt: askedTimes.length ? Math.min(...askedTimes) : null,
    updatedAt: client.updatedAt,
  }
}
