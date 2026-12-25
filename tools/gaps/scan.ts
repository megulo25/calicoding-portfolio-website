#!/usr/bin/env bun
// Weekly repo scan for the admin Gaps tab.
//
// Reads a checkout of each client repo's main branch, looks for features that
// can be told apart by their code or config (Sentry, cost tags, backups,
// sitemaps…), and updates the previous inventory with what it finds. It only
// ever turns "no" into "yes": a feature that the scan can't see keeps its
// earlier value, so a gap never reopens because a search missed something, and
// features the scan has no rule for stay as they were. A "partial" feature
// stays partial (the scan can see that something is there, not that it's
// finished); the summary lists those for a person to look at.
//
//   bun tools/gaps/scan.ts --repos DIR --previous prev.json --out next.json \
//     [--states states.json] [--reported reported.json] [--summary summary.json] [--today 2026-12-28]
//
// DIR holds one checkout per repo, named like the repo (e.g. DIR/askafri).
// prev.json is ADMIN_KV "gaps:inventory"; states.json is "gaps:state";
// reported.json is "gaps:reported" ({ key: date told }). Missing optional files
// count as empty. next.json is what to write back to "gaps:inventory".
// summary.json lists what changed: features the scan found, gaps that opened
// (minus ones marked not for this project and ones already reported) and gaps
// that closed. It never contains file contents, only paths.

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { join, relative } from "node:path"
import { computeGaps, parseInventory, type GapState, type Inventory } from "../../worker/gaps/compute"
import type { Section } from "../../worker/gaps/catalog"
import { SCAN_PROJECTS, type ScanProject } from "./projects"

// ---------------------------------------------------------------- files

const SKIP_DIRS = new Set([
  ".git", "node_modules", ".next", "out", "build", "dist", ".sst", "cdk.out", "Pods", ".gradle", "DerivedData",
  "graphify-out", ".open-next", "coverage", ".turbo", ".expo", "vendor", "wp-includes",
])
const TEXT_EXT = /\.(ts|tsx|js|jsx|mjs|cjs|json|ya?ml|toml|md|html|swift|kt|kts|gradle|xml|plist|entitlements|xcstrings|strings|txt|webmanifest|css)$/i
const MAX_FILE = 400_000

interface RepoFile {
  /** Path from the repo root, with forward slashes. */
  path: string
  read: () => string
}

function walk(root: string, dirs: string[], skip: string[]): RepoFile[] {
  const out: RepoFile[] = []
  const seen = new Set<string>()
  const skipped = (rel: string) => skip.some((s) => rel === s || rel.startsWith(`${s}/`))
  const visit = (abs: string) => {
    const rel = relative(root, abs).split("\\").join("/")
    if (rel && skipped(rel)) return
    let st
    try {
      st = statSync(abs)
    } catch {
      return
    }
    if (st.isDirectory()) {
      const name = abs.split("/").pop() ?? ""
      if (rel && SKIP_DIRS.has(name)) return
      for (const child of readdirSync(abs)) visit(join(abs, child))
      return
    }
    if (seen.has(rel)) return
    seen.add(rel)
    let cache: string | null = null
    out.push({
      path: rel,
      read: () => {
        if (cache !== null) return cache
        cache = TEXT_EXT.test(rel) && st.size <= MAX_FILE ? readFileSync(abs, "utf8") : ""
        return cache
      },
    })
  }
  for (const d of dirs) visit(d === "." ? root : join(root, d))
  return out
}

/** First file whose path matches. */
function findPath(files: RepoFile[], path: RegExp): string | null {
  return files.find((f) => path.test(f.path))?.path ?? null
}

/** First file whose path matches `path` and whose text matches `text`. */
function grep(files: RepoFile[], path: RegExp, text: RegExp): string | null {
  for (const f of files) if (path.test(f.path) && text.test(f.read())) return f.path
  return null
}

// ---------------------------------------------------------------- rules

interface Scope {
  ops: RepoFile[]
  web: RepoFile[]
  mobile: RepoFile[]
  /** The whole repo (minus skipped folders), for workflows and root docs. */
  all: RepoFile[]
}

type Rule = (s: Scope) => string | null

const CODE = /\.(ts|tsx|js|jsx|mjs|cjs)$/
const IAC = /(^|\/)(sst\.config\.ts|.*\/(infra|amplify|backend)\/.*\.(ts|js)|infra\/.*\.(ts|js)|amplify\/.*\.(ts|js)|backend\.ts)$/
const NATIVE = /\.(swift|kt|kts|gradle)$/
const WORKFLOW = /^\.github\/workflows\/.*\.ya?ml$/

function workflow(s: Scope, text: RegExp, needTrigger = false): string | null {
  for (const f of s.all) {
    if (!WORKFLOW.test(f.path)) continue
    const t = f.read()
    if (needTrigger && !/\bon:\s*(\[[^\]]*\b(push|pull_request)\b|\n\s+(push|pull_request)\b|\s*(push|pull_request)\b)/.test(t)) continue
    if (text.test(t)) return f.path
  }
  return null
}

/** Rules the scan can check. A rule returns the file that shows the feature, or null. */
export const RULES: Record<Section, Record<string, Rule>> = {
  ops: {
    aws_cost_tags_iac: (s) =>
      grep(s.ops, IAC, /Tags\.of\([^)]*\)\.add\(\s*["']Client["']/) ??
      grep(s.ops, IAC, /(defaultTags|tags)\s*:\s*\{[\s\S]{0,400}?\bClient\s*:/),
    db_backups: (s) =>
      grep(s.ops, CODE, /pointInTimeRecovery(Enabled)?\s*:\s*true|pointInTimeRecoverySpecification\s*:\s*\{\s*pointInTimeRecoveryEnabled\s*:\s*true|pointInTimeRecovery\s*:\s*\{\s*enabled\s*:\s*true/),
    error_monitoring: (s) => grep(s.ops, /(^|\/)package\.json$/, /"@sentry\//),
    alarms: (s) => grep(s.ops, CODE, /new\s+(cloudwatch\.)?Alarm\(|cloudwatch\.MetricAlarm\(|aws\.cloudwatch\.MetricAlarm/),
    ci_checks: (s) => workflow(s, /\b(lint|typecheck|tsc|bun test|npm test|pnpm test|vitest|jest|xcodebuild test|gradlew\S* test|testDebugUnitTest)\b/, true),
    auto_deploy: (s) => workflow(s, /\b(sst deploy|wrangler deploy|cdk deploy|ampx pipeline-deploy|fastlane|upload-testflight|altool|upload-google-play|gh-pages|pages deploy)\b/i),
    unit_tests: (s) =>
      findPath(s.all, /\.(test|spec)\.(ts|tsx|js|mjs)$|(^|\/)[A-Za-z]+Tests\/(?!.*UITests).*\.swift$|\/src\/test\/.*\.kt$/),
    e2e_tests: (s) => findPath(s.all, /playwright\.config\.|cypress\.config\.|UITests\/.*\.swift$|\/src\/androidTest\/.*\.kt$/),
    dependabot: (s) => findPath(s.all, /^\.github\/dependabot\.ya?ml$|^renovate\.json5?$|^\.github\/renovate\.json5?$/),
    security_headers: (s) => {
      const csp = grep(s.ops, /\.(ts|tsx|js|mjs|json|toml)$|_headers$/, /Content-Security-Policy/)
      const hsts = grep(s.ops, /\.(ts|tsx|js|mjs|json|toml)$|_headers$/, /Strict-Transport-Security/)
      return csp && hsts ? csp : null
    },
    abuse_protection: (s) => grep(s.ops, CODE, /turnstile|recaptcha|hcaptcha|honeypot|rateLimit|rate_limit|throttlingRateLimit/i),
    docs_runbook: (s) => findPath(s.all, /(^|\/)(HOSTING|RELEASING|DEPLOYMENT|DEPLOYING|RUNBOOK)\.md$/i),
    uptime_monitoring: (s) => grep(s.ops, CODE, /route53\.(Cfn)?HealthCheck|aws\.route53\.HealthCheck|synthetics\.Canary|uptimerobot|betteruptime/i),
  },
  web: {
    sitemap_robots: (s) => {
      const site = findPath(s.web, /(^|\/)(app\/sitemap\.(ts|js|xml)|public\/sitemap\.xml|sitemap\.xml)$/)
      const robots = findPath(s.web, /(^|\/)(app\/robots\.(ts|js|txt)|public\/robots\.txt|robots\.txt)$/)
      return site && robots ? site : null
    },
    structured_data: (s) => grep(s.web, /\.(tsx|jsx|ts|html)$/, /application\/ld\+json/),
    social_cards: (s) => findPath(s.web, /(^|\/)(opengraph|twitter)-image\.(tsx|ts|png|jpe?g)$/) ?? grep(s.web, /\.(tsx|ts|html)$/, /og:image|openGraph\s*:\s*\{[\s\S]{0,600}?images\s*:/),
    favicon_icons: (s) => findPath(s.web, /(^|\/)(app\/(icon|apple-icon)\.(png|svg|tsx|ico)|favicon\.ico|apple-touch-icon[^/]*\.png)$/),
    web_manifest: (s) => findPath(s.web, /(^|\/)(app\/manifest\.(ts|json)|[^/]*\.webmanifest|public\/manifest\.json)$/),
    custom_404: (s) => findPath(s.web, /(^|\/)(not-found\.(tsx|jsx)|404\.(html|tsx))$/),
    privacy_terms_pages: (s) => {
      const privacy = findPath(s.web, /(^|\/)(app|pages|src\/pages|src\/routes)\/.*privacy[^/]*\/(page\.(tsx|mdx)|index\.(tsx|html))$|(^|\/)privacy[^/]*\.(tsx|html|mdx)$/i)
      const terms = findPath(s.web, /(^|\/)(app|pages|src\/pages|src\/routes)\/.*terms[^/]*\/(page\.(tsx|mdx)|index\.(tsx|html))$|(^|\/)terms[^/]*\.(tsx|html|mdx)$/i)
      return privacy && terms ? privacy : null
    },
    developer_credit: (s) => grep(s.web, /\.(tsx|jsx|html)$/, /Megulo Abebe/),
  },
  mobile: {
    crash_reporting: (s) => grep(s.mobile, NATIVE, /^\s*import Sentry\b|SentrySDK\.start|io\.sentry/m),
    feature_flags: (s) => grep(s.mobile, NATIVE, /LaunchDarkly|\bLDClient\b/),
    in_app_update_prompt: (s) => grep(s.mobile, NATIVE, /itunes\.apple\.com\/lookup|AppUpdateManager/),
    push_notifications: (s) => grep(s.mobile, NATIVE, /registerForRemoteNotifications|FirebaseMessagingService/),
    biometric_unlock: (s) => grep(s.mobile, NATIVE, /\bLAContext\b|BiometricPrompt/),
    deep_links: (s) => grep(s.mobile, /\.(entitlements|xml|plist)$/, /applinks:|android:autoVerify="true"/),
    in_app_review_prompt: (s) => grep(s.mobile, NATIVE, /SKStoreReviewController|\.requestReview\b|ReviewManagerFactory/),
    developer_credit_in_settings: (s) => grep(s.mobile, /\.(swift|kt|xml|xcstrings|strings)$/, /Megulo Abebe/),
    ci_build_upload: (s) => workflow(s, /\b(testflight|upload-to-app-store|altool|pilot|upload-google-play|upload_to_play_store|bundleRelease|gradle-play-publisher)\b/i),
    e2e_ui_tests: (s) => findPath(s.mobile, /UITests\/.*\.swift$|\/src\/androidTest\/.*\.kt$/),
    multilingual: (s) =>
      findPath(s.mobile, /\/(?!en\.|en-|Base\.)[a-z]{2}(-[A-Za-z]+)?\.lproj\/.*\.strings$|\/res\/values-[a-z]{2}(-r[A-Z]{2})?\/strings\.xml$/) ??
      grep(s.mobile, /\.xcstrings$/, /"(am|ti|es|fr|ar|de|zh-Hans)"\s*:\s*\{\s*"stringUnit"/),
  },
}

// ---------------------------------------------------------------- scan

export interface Found {
  project: string
  section: Section
  feature: string
  was: string
  evidence: string
}

export interface ScanResult {
  inventory: Inventory
  found: Found[]
  /** Partial features where the scan found something. Left as partial; worth a look. */
  partialSeen: Found[]
  /** Features the inventory says a project has that the scan couldn't see. Kept as they were; listed for a look. */
  unconfirmed: Array<{ project: string; section: Section; feature: string }>
  missingRepos: string[]
}

export function scan(reposDir: string, previous: Inventory, today: string, projects: ScanProject[] = SCAN_PROJECTS): ScanResult {
  const next: Inventory = JSON.parse(JSON.stringify(previous)) as Inventory
  next.checkedOn = today
  const found: Found[] = []
  const partialSeen: Found[] = []
  const unconfirmed: ScanResult["unconfirmed"] = []
  const missingRepos: string[] = []

  for (const sp of projects) {
    const p = next.projects.find((x) => x.id === sp.id)
    if (!p) continue
    const root = join(reposDir, sp.repo.split("/")[1] ?? "")
    if (!existsSync(root)) {
      missingRepos.push(sp.repo)
      continue
    }
    const skip = sp.skip ?? []
    const scope: Scope = {
      ops: walk(root, sp.ops, skip),
      web: sp.web ? walk(root, sp.web, skip) : [],
      mobile: sp.mobile ? walk(root, sp.mobile, skip) : [],
      all: walk(root, ["."], skip),
    }
    for (const section of ["ops", "web", "mobile"] as const) {
      const entries = p[section]
      if (!entries) continue
      for (const [feature, rule] of Object.entries(RULES[section])) {
        const entry = entries[feature]
        if (entry?.v === "n/a") continue
        const hit = rule(scope)
        if (hit && entry?.v === "partial") {
          partialSeen.push({ project: p.id, section, feature, was: "partial", evidence: hit })
        } else if (hit && entry?.v !== "yes") {
          found.push({ project: p.id, section, feature, was: entry?.v ?? "unknown", evidence: hit })
          entries[feature] = { v: "yes", e: `Repo scan ${today}: ${hit}` }
        } else if (!hit && entry?.v === "yes") {
          unconfirmed.push({ project: p.id, section, feature })
        }
      }
    }
  }
  return { inventory: next, found, partialSeen, unconfirmed, missingRepos }
}

/** Open gaps (not marked done or not for this project), by key. */
function openGaps(inv: Inventory, states: Record<string, GapState>) {
  const out = new Map<string, { project: string; label: string; priority: string; has: string[] }>()
  for (const p of computeGaps(inv, states).projects) {
    for (const g of p.gaps) {
      if (g.state !== "open") continue
      out.set(g.key, { project: p.name, label: g.label, priority: g.priority, has: g.refs.map((r) => r.name) })
    }
  }
  return out
}

export function summarize(previous: Inventory, result: ScanResult, states: Record<string, GapState>, reported: Record<string, string>) {
  const before = openGaps(previous, states)
  const after = openGaps(result.inventory, states)
  const opened = [...after].filter(([key]) => !before.has(key) && !reported[key]).map(([key, g]) => ({ key, ...g }))
  const closed = [...before].filter(([key]) => !after.has(key)).map(([key, g]) => ({ key, project: g.project, label: g.label }))
  return {
    checkedOn: result.inventory.checkedOn,
    found: result.found,
    partialSeen: result.partialSeen,
    opened,
    closed,
    unconfirmed: result.unconfirmed,
    missingRepos: result.missingRepos,
  }
}

// ---------------------------------------------------------------- CLI

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 ? process.argv[i + 1] : undefined
}

function readJson<T>(path: string | undefined, fallback: T): T {
  if (!path || !existsSync(path)) return fallback
  return JSON.parse(readFileSync(path, "utf8")) as T
}

function pacificToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date())
}

if (process.argv[1]?.endsWith("scan.ts")) {
  const repos = arg("repos")
  const prevPath = arg("previous")
  const outPath = arg("out")
  if (!repos || !prevPath || !outPath) {
    console.error("Usage: bun tools/gaps/scan.ts --repos DIR --previous prev.json --out next.json [--states s.json] [--reported r.json] [--summary sum.json] [--today YYYY-MM-DD]")
    process.exit(2)
  }
  const parsed = parseInventory(readJson<unknown>(prevPath, null))
  if ("error" in parsed) {
    console.error(`previous inventory: ${parsed.error}`)
    process.exit(2)
  }
  const result = scan(repos, parsed, arg("today") ?? pacificToday())
  const checked = parseInventory(result.inventory)
  if ("error" in checked) {
    console.error(`new inventory failed its check: ${checked.error}`)
    process.exit(1)
  }
  writeFileSync(outPath, JSON.stringify(checked))
  const summary = summarize(parsed, result, readJson(arg("states"), {}), readJson(arg("reported"), {}))
  const summaryPath = arg("summary")
  if (summaryPath) writeFileSync(summaryPath, JSON.stringify(summary, null, 1))
  console.log(
    `Scanned ${SCAN_PROJECTS.length - result.missingRepos.length} repos: ${summary.found.length} features found, ` +
      `${summary.opened.length} new gaps, ${summary.closed.length} closed` +
      (result.missingRepos.length ? `. Missing checkouts: ${result.missingRepos.join(", ")}` : ""),
  )
}
