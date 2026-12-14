// What counts as "looks like a password or key", shared by the worker (which
// refuses it) and the admin page (which finds it in a Pulse file before upload,
// so it never leaves the Mac). Keys and passwords stay on your own computer;
// the admin only ever notes that access was given.

interface SecretKind {
  label: string
  pattern: RegExp
  /** For a labelled value: whether what follows the label looks like a real secret. */
  value?: (raw: string) => boolean
}

// Words that often follow "password:" in a note about where a secret lives.
const NOT_SECRETS = new Set(["1password", "keychain", "bitwarden", "lastpass", "dashlane", "n/a", "none", "tbd"])

/**
 * Whether the word after "password:" (or "api key:", "secret:") looks like a
 * real value rather than a note. Notes use ordinary words ("set from the
 * terminal", "lives in Keychain") or name a variable ("SITE_PASSWORD"); a real
 * value is a single run of 6 or more characters with a digit or a symbol in it.
 */
function looksLikeValue(raw: string): boolean {
  const word = raw.replace(/^[("'`[<]+/, "").replace(/[)"'`\].,;:!?>]+$/, "")
  if (word.length < 6) return false
  if (NOT_SECRETS.has(word.toLowerCase())) return false
  if (/^[A-Z][A-Z0-9]*(_[A-Z0-9]+)+$/.test(word)) return false // an env variable's name
  if (/^[A-Za-z]+(-[A-Za-z]+)+$/.test(word)) return false // a hyphenated phrase
  if (/^https?:\/\//i.test(word)) return false // a link to where it's kept
  return /[0-9]/.test(word) || /[^A-Za-z0-9]/.test(word)
}

const KINDS: SecretKind[] = [
  { label: "a Stripe key", pattern: /\b(sk|rk|pk)_(live|test)_[A-Za-z0-9]{8,}/ },
  { label: "a Stripe webhook secret", pattern: /\bwhsec_[A-Za-z0-9]{8,}/ },
  { label: "a GitHub token", pattern: /\bgh[pousr]_[A-Za-z0-9]{20,}/ },
  { label: "a GitHub token", pattern: /\bgithub_pat_[A-Za-z0-9_]{20,}/ },
  { label: "an AWS key", pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { label: "a Google API key", pattern: /\bAIza[0-9A-Za-z_-]{30,}/ },
  { label: "a Slack token", pattern: /\bxox[abprs]-[A-Za-z0-9-]{10,}/ },
  { label: "a private key", pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/ },
  { label: "a sign-in token (JWT)", pattern: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/ },
  {
    label: 'a line like "password: …" or "api key: …" with a value after it',
    pattern: /\b(password|passwd|pwd|passcode|api[ _-]?key|secret)\s*[:=]\s*(\S+)/i,
    value: looksLikeValue,
  },
]

function matches(kind: SecretKind, text: string): boolean {
  if (!kind.value) return kind.pattern.test(text)
  const all = new RegExp(kind.pattern.source, `${kind.pattern.flags}g`)
  for (const m of text.matchAll(all)) if (kind.value(m[2] ?? "")) return true
  return false
}

/** What kind of secret the text seems to hold, or null. */
export function secretKind(value: string): string | null {
  return KINDS.find((k) => matches(k, value))?.label ?? null
}

/** True when text looks like a password, API key or token. */
export function looksSecret(value: string): boolean {
  return secretKind(value) !== null
}

/** Replaces each secret-looking part of the text, keeping the rest. */
export function stripSecrets(value: string): string {
  return KINDS.reduce((text, k) => {
    const all = new RegExp(k.pattern.source, `${k.pattern.flags}g`)
    if (!k.value) return text.replace(all, "[removed]")
    const check = k.value
    return text.replace(all, (whole: string, _label: string, raw: string) => (check(raw) ? "[removed]" : whole))
  }, value)
}

export interface SecretHit {
  /** Where it is, in words, without repeating any of the text. */
  where: string
  kind: string
}

const COLLECTION: Record<string, string> = {
  projects: "project details",
  work: "a work item",
  asks: "something an agent asked you",
  activity: "an activity line",
  tasks: "a task",
  requests: "a client request",
  features: "a feature note",
  suggestions: "a suggestion",
  gapDecisions: "a feature-gap decision",
  portfolio: "a portfolio draft",
  quarantine: "a set-aside entry",
  settings: "settings",
}

function dateOf(item: Record<string, unknown>): string {
  const iso = [item.at, item.createdAt, item.startedAt, item.updatedAt].find((v): v is string => typeof v === "string")
  const ms = iso ? Date.parse(iso) : NaN
  return Number.isFinite(ms) ? ` from ${new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : ""
}

/**
 * Every secret-looking string in a Pulse board, described by project and the
 * kind of entry it is in. Never repeats the text itself.
 */
export function findSecrets(board: unknown): SecretHit[] {
  if (!board || typeof board !== "object") return []
  const root = board as Record<string, unknown>
  const projects = Array.isArray(root.projects) ? (root.projects as Record<string, unknown>[]) : []
  const projectName = (id: unknown) => {
    const name = projects.find((p) => p && p.id === id)?.name
    return typeof name === "string" && !looksSecret(name) ? name : null
  }
  const hits: SecretHit[] = []

  for (const [key, value] of Object.entries(root)) {
    const entries = Array.isArray(value) ? value : [value]
    entries.forEach((entry, index) => {
      walk(entry, [], (text, path) => {
        const kind = secretKind(text)
        if (!kind) return
        const item = entry && typeof entry === "object" ? (entry as Record<string, unknown>) : {}
        const field = path.filter((p) => typeof p === "string").join(" › ") || "text"
        let owner: string | null
        if (key === "projects") {
          owner = typeof item.name === "string" && !looksSecret(item.name) ? item.name : `project ${index + 1}`
        } else {
          owner = projectName(item.projectId) ?? (key === "tasks" ? "All projects" : null)
        }
        const what = COLLECTION[key] ?? key
        hits.push({ where: `${owner ? `${owner}: ` : ""}${what}${key === "projects" ? "" : dateOf(item)} (${field})`, kind })
      })
    })
  }
  return hits
}

/** A copy of the board with every secret-looking part replaced by "[removed]". */
export function stripBoard<T>(board: T): T {
  return map(board, stripSecrets) as T
}

function walk(value: unknown, path: (string | number)[], visit: (text: string, path: (string | number)[]) => void): void {
  if (typeof value === "string") visit(value, path)
  else if (Array.isArray(value)) value.forEach((v, i) => walk(v, [...path, i], visit))
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) walk(v, [...path, k], visit)
  }
}

function map(value: unknown, fn: (text: string) => string): unknown {
  if (typeof value === "string") return fn(value)
  if (Array.isArray(value)) return value.map((v) => map(v, fn))
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, map(v, fn)]))
  }
  return value
}
