// Which repo each Gaps-tab project lives in, and which folders hold its back
// end, website and mobile apps. The scan reads only these folders.

export interface ScanProject {
  /** Project id in the inventory (worker/gaps/catalog.ts PROJECT_META). */
  id: string
  /** owner/name on GitHub. The scan expects a checkout in <repos>/<name>. */
  repo: string
  ops: string[]
  web?: string[]
  mobile?: string[]
  /** Folders to leave out everywhere, e.g. a frozen old app. */
  skip?: string[]
}

export const SCAN_PROJECTS: ScanProject[] = [
  { id: "addis-market-store", repo: "megulo25/addis-market-website", ops: ["."], web: ["."] },
  { id: "venture-city-plumbing", repo: "megulo25/venture-city-plumbing-website", ops: ["."], web: ["."] },
  { id: "axum-market", repo: "megulo25/axum-market-website", ops: ["."], web: ["."] },
  { id: "the-baby-trader", repo: "megulo25/the-baby-trader-website", ops: ["."], web: ["."] },
  { id: "awash", repo: "megulo25/awash-ethiopian-restaurant", ops: ["."], web: ["."] },
  { id: "addis-restaurant", repo: "megulo25/addis-restaurant-website", ops: ["."], web: ["."] },
  { id: "ask-afri", repo: "megulo25/askafri", ops: ["backend", "web", ".github"], web: ["web"], mobile: ["ios", "android"] },
  {
    id: "addis-tab",
    repo: "megulo25/addis_tab",
    ops: ["backend", "apps/web", ".github"],
    web: ["apps/web"],
    mobile: ["apps/ios", "apps/android"],
    skip: ["apps/legacy-expo"],
  },
  { id: "dmaasd", repo: "megulo25/dmaasd", ops: ["amplify", "scripts", ".github"], mobile: ["ios-app", "android-app"], skip: ["src"] },
  {
    id: "addis-market-time",
    repo: "megulo25/time-tracker",
    ops: ["infra", "backend", "web", ".github"],
    web: ["web"],
    mobile: ["ios", "android"],
  },
  { id: "tabata", repo: "megulo25/tabata", ops: [".github", "docs"], mobile: ["ios", "android"] },
  { id: "gitwise", repo: "megulo25/GitWise", ops: [".github", "docs"], mobile: ["ios", "android"] },
]
