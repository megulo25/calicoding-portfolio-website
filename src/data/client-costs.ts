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
