// The PR agent's view of the admin: a queue of Pulse and Gaps items it can
// turn into pull requests, and a record of what it did with each.
//
// The agent (tools/pr-agent) runs on Megulo's own machine with its own
// Cloudflare Access service token (AGENT_TOKEN_ID). That token reaches only
// these routes. The agent only ever opens pull requests: merging, deploying
// and releasing stay with Megulo.
//
// ADMIN_KV key:
//   agent:claims  { [itemKey]: Claim }  what the agent did with each item
//
// Item keys:
//   gap:<project>|<section.feature>   a gap from the Gaps tab
//   req:<request id>                  a Pulse request (status open)
//   task:<task id>:<project id>       a Pulse "task for all projects", for one project

import { looksSecret } from "../src/data/secrets"
import { slug } from "../src/data/client-costs"
import { HttpError, type Env } from "./env"
import { getGaps, setGapState } from "./gaps"
import type { Inventory } from "./gaps/compute"
import type { PulseStore } from "./pulse/store"

const CLAIMS_KEY = "agent:claims"
const AGENT_NAME = "pr-agent"
/** A failed attempt is tried again after this long. */
const RETRY_AFTER_MS = 7 * 24 * 60 * 60 * 1000

/** This site's own repo, for Pulse items on the portfolio project. */
const SITE_PROJECT = { pulseId: "proj-megulo-abebe-portfolio-meguloabebe-com", repo: "megulo25/calicoding-portfolio-website" }

/**
 * Pulse project id → Gaps project id, where the names don't already match
 * (same pairs as the client cards in src/data/client-costs.ts).
 */
const PULSE_TO_GAPS: Record<string, string> = {
  "proj-addis-market": "addis-market-store",
  "proj-addis-market-time": "addis-market-time",
  "proj-addistab": "addis-tab",
  "proj-ask-afri-apps": "ask-afri",
  "proj-plumbing-business-website": "venture-city-plumbing",
  "proj-awash-ethiopian-restaurant-market": "awash",
}

/**
 * open: pull request open, waiting on Megulo.
 * merged / closed: Megulo merged it, or closed it without merging (not tried again).
 * blocked: the agent couldn't do it without something from Megulo (an account, a key, a decision). Not tried again until cleared.
 * failed: the attempt went wrong. Tried again after a week.
 */
export type ClaimState = "open" | "merged" | "closed" | "blocked" | "failed"

export interface Claim {
  state: ClaimState
  title: string
  repo: string
  pr: string | null
  note: string
  /** Pulse work item that tracks this pull request, for Pulse items. */
  workId: string | null
  at: string
}

export interface QueueItem {
  key: string
  source: "request" | "task" | "gap"
  title: string
  details: string
  priority: "client request" | "task" | "important" | "recommended"
  project: { id: string; name: string }
  repo: string
  /** For a gap: projects that already have the feature, with their repo, as an example to follow. */
  examples: Array<{ name: string; repo: string; how: string }>
  /** For a gap the project has part of: what it has now. */
  now: string | null
}

type PulseData = {
  projects: Array<{ id: string; name: string; type?: string }>
  requests?: Array<{ id: string; projectId: string; title: string; details?: string; kind?: string; status: string }>
  tasks?: Array<{ id: string; title: string; details?: string; kind: string; includeNew: boolean; appliesTo: string[]; status: string; results: Record<string, unknown> }>
}

function pulseBoard(env: Env): DurableObjectStub<PulseStore> {
  return env.PULSE.get(env.PULSE.idFromName("board"))
}

export async function loadClaims(env: Env): Promise<Record<string, Claim>> {
  return ((await env.ADMIN_KV.get(CLAIMS_KEY, "json")) as Record<string, Claim> | null) ?? {}
}

async function saveClaims(env: Env, claims: Record<string, Claim>): Promise<void> {
  await env.ADMIN_KV.put(CLAIMS_KEY, JSON.stringify(claims))
}

/** A claim still keeps its item out of the queue. */
function holds(claim: Claim | undefined, now: number): boolean {
  if (!claim) return false
  if (claim.state === "failed") return now - Date.parse(claim.at) < RETRY_AFTER_MS
  return true
}

/** The repo for a Pulse project, or null when the agent doesn't know where its code lives. */
function repoForPulse(projectId: string, projectName: string, inventory: Inventory | null): { repo: string; gapsId: string | null } | null {
  if (projectId === SITE_PROJECT.pulseId) return { repo: SITE_PROJECT.repo, gapsId: null }
  const projects = inventory?.projects ?? []
  const mapped = PULSE_TO_GAPS[projectId]
  const nameSlug = slug(projectName)
  const match = projects.find((p) => p.id === mapped) ?? projects.find((p) => p.id === nameSlug || slug(p.name) === nameSlug)
  return match ? { repo: match.repo, gapsId: match.id } : null
}

function taskApplies(t: NonNullable<PulseData["tasks"]>[number], p: PulseData["projects"][number]): boolean {
  if (t.status !== "open") return false
  if (t.kind !== "all" && (p.type ?? "website") !== t.kind) return false
  return t.includeNew || t.appliesTo.includes(p.id)
}

/**
 * Everything the agent could pick up, best first: open client requests on the
 * Pulse board, then Pulse tasks for all projects, then important and
 * recommended gaps. Leaves out gaps marked done or "Not for this project",
 * "Check it fits" gaps (those need Megulo's judgment), and items it already has
 * a pull request for or is blocked on.
 */
export async function buildQueue(env: Env): Promise<{ items: QueueItem[]; unmatched: string[] }> {
  const [board, gaps, claims, inventory] = await Promise.all([
    pulseBoard(env).read(),
    getGaps(env),
    loadClaims(env),
    env.ADMIN_KV.get("gaps:inventory", "json") as Promise<Inventory | null>,
  ])
  // The stub types the board as unserializable; it is plain JSON.
  const data = (board as unknown as { data: PulseData }).data
  const now = Date.now()
  const items: QueueItem[] = []
  const unmatched = new Set<string>()
  const projects = new Map(data.projects.map((p) => [p.id, p]))

  for (const r of data.requests ?? []) {
    if (r.status !== "open") continue
    const p = projects.get(r.projectId)
    if (!p) continue
    const where = repoForPulse(p.id, p.name, inventory)
    if (!where) {
      unmatched.add(p.name)
      continue
    }
    const key = `req:${r.id}`
    if (holds(claims[key], now)) continue
    items.push({ key, source: "request", title: r.title, details: r.details ?? "", priority: "client request", project: { id: p.id, name: p.name }, repo: where.repo, examples: [], now: null })
  }

  for (const t of data.tasks ?? []) {
    for (const p of data.projects) {
      if (!taskApplies(t, p) || t.results[p.id]) continue
      const where = repoForPulse(p.id, p.name, inventory)
      if (!where) {
        unmatched.add(p.name)
        continue
      }
      const key = `task:${t.id}:${p.id}`
      if (holds(claims[key], now)) continue
      items.push({ key, source: "task", title: t.title, details: t.details ?? "", priority: "task", project: { id: p.id, name: p.name }, repo: where.repo, examples: [], now: null })
    }
  }

  const repoOf = new Map((inventory?.projects ?? []).map((p) => [p.id, p.repo]))
  const gapItems: QueueItem[] = []
  for (const p of gaps.projects) {
    for (const g of p.gaps) {
      if (g.state !== "open" || g.priority === "fit") continue
      const key = `gap:${g.key}`
      if (holds(claims[key], now)) continue
      gapItems.push({
        key,
        source: "gap",
        title: g.label,
        details: g.note ?? "",
        priority: g.priority,
        project: { id: p.id, name: p.name },
        repo: p.repo,
        examples: g.refs.slice(0, 3).map((r) => ({ name: r.name, repo: repoOf.get(r.id) ?? "", how: r.how })),
        now: g.now,
      })
    }
  }
  // Important gaps before recommended ones, across all projects.
  gapItems.sort((a, b) => Number(a.priority !== "important") - Number(b.priority !== "important"))
  items.push(...gapItems)

  return { items, unmatched: [...unmatched] }
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : ""
}

const PR_URL = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/\d+$/

async function pulse(env: Env, pos: string[], flags: Record<string, string | boolean> = {}): Promise<string> {
  const result = await pulseBoard(env).command(pos, { ...flags, agent: AGENT_NAME }, AGENT_NAME)
  if (result.code !== 0) throw new HttpError(400, `Pulse: ${result.output}`)
  return result.output
}

/**
 * The agent opened a pull request for an item. For a Pulse item this also
 * starts a work item on the board (which moves a request to "in progress")
 * with the pull request's link, so it shows where Megulo already looks.
 */
export async function claimItem(env: Env, body: Record<string, unknown>): Promise<Claim> {
  const key = text(body.key, 300)
  const pr = text(body.pr, 300)
  const note = text(body.note, 500)
  if (looksSecret(note)) throw new HttpError(400, "That note looks like it contains a key or password.")

  const { items } = await buildQueue(env)
  const item = items.find((i) => i.key === key)
  if (!item) throw new HttpError(409, "That item isn't in the queue any more.")
  const match = PR_URL.exec(pr)
  if (!match || match[1]?.toLowerCase() !== item.repo.toLowerCase()) throw new HttpError(400, `Send the pull request's link in ${item.repo}.`)

  let workId: string | null = null
  if (item.source !== "gap") {
    const flags: Record<string, string> = {}
    if (item.source === "request") flags.request = key.slice("req:".length)
    const started = await pulse(env, ["start", item.project.id, `Pull request: ${item.title}`], flags)
    workId = started.split("\n")[0]?.trim() || null
    if (workId) await pulse(env, ["progress", workId, `Pull request opened for review: ${pr}`])
  }

  const claims = await loadClaims(env)
  const claim: Claim = { state: "open", title: item.title, repo: item.repo, pr, note, workId, at: new Date().toISOString() }
  claims[key] = claim
  await saveClaims(env, claims)
  return claim
}

/**
 * What became of an item: Megulo merged or closed its pull request, or the
 * agent couldn't do it (blocked: needs Megulo; failed: try again later).
 */
export async function reportItem(env: Env, body: Record<string, unknown>): Promise<Claim> {
  const key = text(body.key, 300)
  const state = body.state as ClaimState
  const note = text(body.note, 500)
  if (!["merged", "closed", "blocked", "failed"].includes(state)) throw new HttpError(400, "state must be merged, closed, blocked or failed.")
  if (looksSecret(note)) throw new HttpError(400, "That note looks like it contains a key or password.")
  if (!/^(gap|req|task):/.test(key)) throw new HttpError(400, "Unknown item.")

  const claims = await loadClaims(env)
  const before = claims[key]

  if (state === "merged" || state === "closed") {
    if (!before || before.state !== "open") throw new HttpError(409, "There's no open pull request for that item.")
    if (before.workId) {
      if (state === "merged") {
        await pulse(env, ["done", before.workId, `Merged: ${before.pr}`])
        const task = /^task:([^:]+):(.+)$/.exec(key)
        if (task?.[1] && task[2]) await pulse(env, ["task-done", task[1], task[2], `Merged: ${before.pr}`], { work: before.workId })
      } else {
        await pulse(env, ["stop", before.workId, `Pull request closed without merging: ${before.pr}`])
      }
    }
    if (state === "merged" && key.startsWith("gap:")) {
      // Merged into the code, so the gap is closed. The weekly scan confirms it.
      await setGapState(env, { key: key.slice("gap:".length), state: "done" })
    }
    claims[key] = { ...before, state, note: note || before.note, at: new Date().toISOString() }
  } else {
    // blocked / failed: only for items the agent tried and didn't open a pull request for.
    const { items } = await buildQueue(env)
    const item = items.find((i) => i.key === key)
    if (!item) throw new HttpError(409, "That item isn't in the queue any more.")
    if (!note) throw new HttpError(400, "Say what's in the way.")
    claims[key] = { state, title: item.title, repo: item.repo, pr: null, note, workId: null, at: new Date().toISOString() }
  }
  await saveClaims(env, claims)
  return claims[key]!
}

/** From the admin page: forget what the agent did with an item, so it can try again. */
export async function clearClaim(env: Env, body: Record<string, unknown>): Promise<Record<string, Claim>> {
  const key = text(body.key, 300)
  const claims = await loadClaims(env)
  if (!claims[key]) throw new HttpError(404, "Nothing to clear for that item.")
  if (claims[key]!.state === "open") throw new HttpError(409, "Its pull request is still open. Close it on GitHub first.")
  delete claims[key]
  await saveClaims(env, claims)
  return claims
}
