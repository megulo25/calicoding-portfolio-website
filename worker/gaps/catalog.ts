// What each checked feature is called on the admin Gaps tab, and how much it matters.
// The keys match worker/gaps/inventory.json (one entry per project and feature).

export type Section = "ops" | "web" | "mobile"

/**
 * important: protects the client or keeps them within store rules (backups, monitoring, security, cost tags).
 * recommended: worth having on every project of that kind.
 * fit: depends on the business, so check it suits this client before adding it.
 */
export type Priority = "important" | "recommended" | "fit"

export interface Feature {
  label: string
  priority: Priority
}

export const SECTION_LABEL: Record<Section, string> = {
  ops: "Back end and operations",
  web: "Website",
  mobile: "Mobile app",
}

export const FEATURES: Record<Section, Record<string, Feature>> = {
  ops: {
    aws_cost_tags_iac: { label: "AWS Client/Project cost tags in the infrastructure code", priority: "important" },
    db_backups: { label: "Database backups (DynamoDB point-in-time recovery)", priority: "important" },
    error_monitoring: { label: "Error monitoring (Sentry)", priority: "important" },
    alarms: { label: "Alarms that email on crashes or errors", priority: "important" },
    ci_checks: { label: "Automatic checks on every push (lint, typecheck, tests)", priority: "important" },
    dependabot: { label: "Dependabot security updates", priority: "important" },
    security_headers: { label: "Security headers (CSP, HSTS, nosniff)", priority: "important" },
    abuse_protection: { label: "Spam and abuse protection on forms and APIs", priority: "important" },
    secret_store: { label: "Secrets kept in a secret store, none in the code", priority: "important" },
    auto_deploy: { label: "Automatic deploy or release pipeline", priority: "recommended" },
    unit_tests: { label: "Unit tests", priority: "recommended" },
    e2e_tests: { label: "End-to-end tests", priority: "recommended" },
    staging_env: { label: "Separate staging stage", priority: "recommended" },
    activity_log: { label: "Activity log of admin changes", priority: "recommended" },
    analytics: { label: "Visitor or usage analytics", priority: "recommended" },
    docs_runbook: { label: "Hosting and deploy runbook", priority: "recommended" },
    uptime_monitoring: { label: "Uptime monitoring", priority: "recommended" },
    transactional_email: { label: "Email notifications (SES)", priority: "fit" },
  },
  web: {
    sitemap_robots: { label: "Sitemap and robots.txt", priority: "recommended" },
    structured_data: { label: "Business details for Google (JSON-LD)", priority: "recommended" },
    social_cards: { label: "Link previews for social media (Open Graph images)", priority: "recommended" },
    favicon_icons: { label: "Favicon and app icons", priority: "recommended" },
    custom_404: { label: "Custom page-not-found page", priority: "recommended" },
    privacy_terms_pages: { label: "Privacy and terms pages", priority: "recommended" },
    accessibility: { label: "Accessibility basics (skip link, labels, reduced motion)", priority: "recommended" },
    image_optimization: { label: "Optimized, responsive images", priority: "recommended" },
    owner_admin: { label: "Owner admin to edit content without code", priority: "recommended" },
    owner_media_upload: { label: "Owner photo and video uploads", priority: "recommended" },
    announcement_banner: { label: "Owner-editable announcement banner", priority: "recommended" },
    homepage_video: { label: "Homepage video", priority: "recommended" },
    guided_help_tours: { label: "Guided help tours in the admin", priority: "recommended" },
    developer_credit: { label: "\u201cSite by Megulo Abebe\u201d credit", priority: "recommended" },
    dark_mode: { label: "Dark mode", priority: "fit" },
    web_manifest: { label: "Installable web app (manifest)", priority: "fit" },
    multilingual: { label: "Amharic or other languages", priority: "fit" },
    contact_or_quote_form: { label: "Contact or quote form", priority: "fit" },
    hours_and_map: { label: "Hours and map", priority: "fit" },
    online_store_or_ordering: { label: "Online store or ordering", priority: "fit" },
    reviews_testimonials: { label: "Reviews and testimonials", priority: "fit" },
    preview_or_demo_page: { label: "Private preview page", priority: "fit" },
    practice_sandbox_mode: { label: "Practice mode with made-up data", priority: "fit" },
  },
  mobile: {
    crash_reporting: { label: "Crash reporting (Sentry)", priority: "important" },
    force_update_min_version: { label: "Force update below a minimum version", priority: "important" },
    in_app_account_deletion: { label: "Delete account in the app (App Store rule)", priority: "important" },
    in_app_update_prompt: { label: "\u201cUpdate available\u201d prompt", priority: "recommended" },
    feature_flags: { label: "Feature flags (LaunchDarkly)", priority: "recommended" },
    ci_build_upload: { label: "Build and upload workflow (TestFlight, Play)", priority: "recommended" },
    e2e_ui_tests: { label: "UI tests", priority: "recommended" },
    store_screenshots_assets: { label: "Store screenshots and assets in the repo", priority: "recommended" },
    dark_mode: { label: "Light, dark and system themes", priority: "recommended" },
    dynamic_type_accessibility: { label: "Large text and accessibility", priority: "recommended" },
    tablet_layout: { label: "iPad and tablet layouts", priority: "recommended" },
    onboarding_flow: { label: "First-run onboarding", priority: "recommended" },
    version_in_settings: { label: "App version in Settings", priority: "recommended" },
    developer_credit_in_settings: { label: "\u201cMade by Megulo Abebe\u201d in Settings", priority: "recommended" },
    support_feedback_contact: { label: "Support or feedback contact in the app", priority: "recommended" },
    analytics: { label: "Usage analytics", priority: "recommended" },
    push_notifications: { label: "Push notifications", priority: "fit" },
    biometric_unlock: { label: "Face ID or fingerprint unlock", priority: "fit" },
    passwordless_or_otp_login: { label: "Sign in with a one-time code", priority: "fit" },
    maintenance_mode: { label: "Maintenance mode", priority: "fit" },
    multilingual: { label: "Amharic or other languages", priority: "fit" },
    deep_links: { label: "Links that open the app", priority: "fit" },
    offline_support: { label: "Works offline", priority: "fit" },
    in_app_review_prompt: { label: "Ask for an App Store review", priority: "fit" },
    whats_new_changelog: { label: "\u201cWhat\u2019s new\u201d screen", priority: "fit" },
  },
}

/** Card group and the AWS Client tag (to link Pulse client cards), per project id. */
export const PROJECT_META: Record<string, { group: "client" | "own"; clientTag: string | null }> = {
  "addis-market-store": { group: "client", clientTag: "addis-market" },
  "addis-tab": { group: "client", clientTag: "addis-market" },
  "addis-market-time": { group: "client", clientTag: "addis-market" },
  "venture-city-plumbing": { group: "client", clientTag: "venture-city-plumbing" },
  "axum-market": { group: "client", clientTag: "axum-market" },
  "the-baby-trader": { group: "client", clientTag: "the-baby-trader" },
  awash: { group: "client", clientTag: "awash" },
  "addis-restaurant": { group: "client", clientTag: null },
  "ask-afri": { group: "client", clientTag: "ask-afri" },
  dmaasd: { group: "client", clientTag: "dmaasd" },
  tabata: { group: "own", clientTag: null },
  gitwise: { group: "own", clientTag: null },
}
