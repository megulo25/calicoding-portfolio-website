import type { CompanyInfo, SocialLink } from "@/types"

// =============================================================================
// Megulo Abebe — Centralized Identity Information
//
// Single source of truth for company identity, contact details, and social
// links. Every page that needs company info should import from here rather
// than hardcoding values.
// =============================================================================

export const COMPANY: CompanyInfo = {
  name: "Megulo Abebe",
  url: "https://meguloabebe.com",
  email: "contact@meguloabebe.com",
  location: "San Diego, CA",
  tagline: "Software Engineer",
  description: "Software engineer shipping iOS, Android, TV and web apps for NBC Sports Next, Credit Acceptance and Solar Turbines — now leading AI-native, agent-driven development.",
  foundedYear: 2019,
  twitter: "@megulo25",
} as const

/** Absolute URL on the live site for a root-relative path, e.g. "/work". */
export function absoluteUrl(path = "/"): string {
  return path === "/" ? `${COMPANY.url}/` : `${COMPANY.url}${path}`
}

export const SOCIAL_LINKS: readonly SocialLink[] = [
  {
    platform: "GitHub",
    url: "https://github.com/megulo25",
    label: "GitHub",
  },
  {
    platform: "LinkedIn",
    url: "https://www.linkedin.com/in/meguloabebe/",
    label: "LinkedIn",
  },
  {
    platform: "X",
    url: "https://x.com/megulo25",
    label: "X / Twitter",
  },
] as const

/**
 * Other public profiles that represent Megulo, listed only in the Person
 * schema's sameAs so search engines connect them to this site. They are
 * not shown as social links in the UI.
 */
export const PROFILE_URLS: readonly string[] = [
  "https://apps.apple.com/us/developer/megulo-abebe/id1488276608",
  "https://play.google.com/store/apps/developer?id=Megulo+Abebe",
] as const
