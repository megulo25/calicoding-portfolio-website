/**
 * JSON-LD structured data generators for SEO.
 */

import { absoluteUrl, COMPANY, PROFILE_URLS, SOCIAL_LINKS } from "@/data/company"

/** Stable id so every schema on the site points at the same person. */
export const PERSON_ID = absoluteUrl("/#person")
import type { Project } from "@/types"

/**
 * Person schema — appears on all pages via root layout.
 */
export function personJsonLd() {
  return {
    "@context": "https://schema.org" as const,
    "@type": "Person" as const,
    "@id": PERSON_ID,
    name: COMPANY.name,
    givenName: "Megulo",
    familyName: "Abebe",
    url: absoluteUrl("/"),
    email: `mailto:${COMPANY.email}`,
    jobTitle: COMPANY.tagline,
    description: COMPANY.description,
    image: absoluteUrl("/images/team/megulo.jpg"),
    address: { "@type": "PostalAddress" as const, addressLocality: "San Diego", addressRegion: "CA", addressCountry: "US" },
    knowsAbout: ["Software engineering", "Mobile development", "React Native", "iOS", "Android", "tvOS", "AI-native engineering"],
    sameAs: [...SOCIAL_LINKS.map((link) => link.url), ...PROFILE_URLS],
  }
}

/**
 * WebSite schema — ties the site to its author so Google shows the name.
 */
export function websiteJsonLd() {
  return {
    "@context": "https://schema.org" as const,
    "@type": "WebSite" as const,
    name: COMPANY.name,
    url: absoluteUrl("/"),
    inLanguage: "en-US",
    author: { "@id": PERSON_ID },
    publisher: { "@id": PERSON_ID },
  }
}

/**
 * CreativeWork schema for a portfolio case study.
 */
export function projectJsonLd(project: Project) {
  const sameAs = [
    project.links.liveUrl,
    project.links.iosAppStore,
    project.links.googlePlay,
    project.links.amazonAppStore,
    project.links.rokuChannelStore,
  ].filter((url): url is string => Boolean(url))

  return {
    "@context": "https://schema.org" as const,
    "@type": "CreativeWork" as const,
    name: project.title,
    description: project.description,
    url: absoluteUrl(`/work/${project.slug}`),
    dateCreated: String(project.year),
    keywords: [...project.platforms, ...project.techStack].join(", "),
    creator: { "@type": "Person" as const, "@id": PERSON_ID, name: COMPANY.name },
    ...(project.thumbnail && { image: absoluteUrl(project.thumbnail) }),
    ...(sameAs.length > 0 && { sameAs }),
  }
}
