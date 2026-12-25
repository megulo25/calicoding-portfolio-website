// Which AWS "Client" cost tag each Pulse project belongs to, for the client
// cards on the admin Pulse tab.
//
// A project whose name, written as a slug, matches its Client tag (e.g. "The
// Baby Trader" → the-baby-trader) needs no entry here. Add one when the names
// differ, or map to null for a project that isn't on AWS.

export interface CostClient {
  /** Name on the card. */
  label: string
  /**
   * The day this client's resources got their Client tag (UTC). Cost Explorer
   * only counts costs under the tag from then on; earlier spend is "Untagged".
   */
  taggedSince: string
}

/** Client tag value → how the card shows it. */
export const COST_CLIENTS: Record<string, CostClient> = {
  "addis-market": { label: "Addis Market", taggedSince: "2026-12-07" },
  "axum-market": { label: "Axum Market", taggedSince: "2026-12-07" },
  "the-baby-trader": { label: "The Baby Trader", taggedSince: "2026-12-07" },
  "venture-city-plumbing": { label: "Venture City Plumbing", taggedSince: "2026-12-07" },
  dmaasd: { label: "DMAASD", taggedSince: "2026-12-19" },
  "ask-afri": { label: "Ask Afri", taggedSince: "2026-12-19" },
  awash: { label: "Awash Ethiopian Restaurant & Market", taggedSince: "2026-12-07" },
}

/**
 * Addis Market's store site has been tagged since Dec 7; Addis Tab and Addis
 * Time joined the same Client tag on Dec 19.
 */
export const COST_CLIENT_NOTES: Record<string, string> = {
  "addis-market": "Store site tagged since Dec 7; Addis Tab and Addis Time since Dec 19.",
}

/** Pulse project id → Client tag value, where the name doesn't already match. null = not on AWS. */
const PROJECT_CLIENT: Record<string, string | null> = {
  "proj-addis-market": "addis-market",
  "proj-addis-market-time": "addis-market",
  "proj-addistab": "addis-market",
  "proj-ask-afri-apps": "ask-afri",
  "proj-plumbing-business-website": "venture-city-plumbing",
  "proj-awash-ethiopian-restaurant-market": "awash",
  "proj-megulo-abebe-portfolio-meguloabebe-com": null,
}

export function slug(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

/** The Client tag for a Pulse project, or null when it isn't on AWS. */
export function costClientFor(projectId: string, projectName: string): string | null {
  if (projectId in PROJECT_CLIENT) return PROJECT_CLIENT[projectId] ?? null
  return slug(projectName)
}

/**
 * Icon on each client card, keyed by Client tag (or Pulse project id for a
 * client that isn't on AWS). Small copies of each client's own app icon or
 * favicon, kept in public/images/clients/. A client with no entry gets its
 * initials in a circle.
 */
export const CLIENT_ICONS: Record<string, string> = {
  "addis-market": "/images/clients/addis-market.png", // addis-market-website/app/icon.png
  "ask-afri": "/images/clients/ask-afri.png", // ethio_connect iOS app icon
  "venture-city-plumbing": "/images/clients/venture-city-plumbing.png", // venture-city-plumbing-website/app/icon.png
  dmaasd: "/images/clients/dmaasd.png", // DMAASD iOS app icon (dmaasd-mobile-app)
  "axum-market": "/images/clients/axum-market.svg", // axum-market-website/app/icon.svg
  "the-baby-trader": "/images/clients/the-baby-trader.svg", // the_baby_trader/app/icon.svg
  awash: "/images/clients/awash.svg", // awash_ethiopian_restaurant/app/icon.svg
  "proj-megulo-abebe-portfolio-meguloabebe-com": "/brand/logo-mark.svg", // this site's own logo
}

/** Up to two initials for a client with no icon, e.g. "Venture City Plumbing" → "VC". */
export function initials(label: string): string {
  const words = label.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean)
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase()
  return words
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("")
}
