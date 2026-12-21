// Turns the feature inventory into gaps: a feature some projects have and another lacks.
// Pure functions, no Worker types, so they can be tested on their own.

import { FEATURES, PROJECT_META, SECTION_LABEL, type Priority, type Section } from "./catalog"

export type Value = "yes" | "partial" | "no" | "n/a"

export interface Entry {
  v: Value
  e: string
}

export interface InventoryProject {
  id: string
  name: string
  kind: "website" | "app"
  repo: string
  platforms?: string[]
  stack?: string
  ops?: Record<string, Entry>
  web?: Record<string, Entry>
  mobile?: Record<string, Entry>
  other_features?: string[]
}

export interface Inventory {
  checkedOn: string
  projects: InventoryProject[]
  /** Extra context on one project's gap, keyed "project|section.feature". */
  notes?: Record<string, string>
}

/** done: added since the check. skip: not needed for this project. */
export type GapState = "open" | "done" | "skip"

export interface GapRef {
  id: string
  name: string
  /** What that project has, in a few words. */
  how: string
}

export interface Gap {
  key: string
  section: Section
  sectionLabel: string
  feature: string
  label: string
  priority: Priority
  /** "partial" when the project has part of it. */
  has: "no" | "partial"
  /** What this project has now, when it has part of it. */
  now: string | null
  note: string | null
  refs: GapRef[]
  state: GapState
}

export interface ProjectGaps {
  id: string
  name: string
  kind: "website" | "app"
  group: "client" | "own"
  clientTag: string | null
  repo: string
  platforms: string[]
  stack: string
  gaps: Gap[]
  open: number
  importantOpen: number
}

export interface Everywhere {
  section: Section
  sectionLabel: string
  feature: string
  label: string
  priority: Priority
}

export interface GapsReport {
  /** Empty until an inventory has been uploaded. */
  checkedOn: string
  projects: ProjectGaps[]
  /** Features no project has yet. */
  missingEverywhere: Everywhere[]
}

const SECTIONS: Section[] = ["ops", "web", "mobile"]
const PRIORITY_RANK: Record<Priority, number> = { important: 0, recommended: 1, fit: 2 }

export function gapKey(projectId: string, section: Section, feature: string): string {
  return `${projectId}|${section}.${feature}`
}

function short(text: string, max = 140): string {
  const t = text.replace(/\s+/g, " ").trim()
  return t.length > max ? `${t.slice(0, max - 1)}\u2026` : t
}

export function computeGaps(inventory: Inventory, states: Record<string, GapState>): GapsReport {
  const projects: ProjectGaps[] = []
  for (const p of inventory.projects) {
    const meta = PROJECT_META[p.id] ?? { group: "client" as const, clientTag: null }
    const gaps: Gap[] = []
    for (const section of SECTIONS) {
      const mine = p[section]
      if (!mine) continue
      for (const [feature, def] of Object.entries(FEATURES[section])) {
        const entry = mine[feature]
        if (!entry || (entry.v !== "no" && entry.v !== "partial")) continue
        // Projects that have it, websites first for a website and apps first for an app.
        const refs = inventory.projects
          .filter((o) => o.id !== p.id && o[section]?.[feature]?.v === "yes")
          .sort((a, b) => Number(b.kind === p.kind) - Number(a.kind === p.kind))
          .map((o) => ({ id: o.id, name: o.name, how: short(o[section]?.[feature]?.e ?? "") }))
        if (refs.length === 0) continue
        const key = gapKey(p.id, section, feature)
        gaps.push({
          key,
          section,
          sectionLabel: SECTION_LABEL[section],
          feature,
          label: def.label,
          priority: def.priority,
          has: entry.v,
          now: entry.v === "partial" ? short(entry.e) : null,
          note: inventory.notes?.[key] ?? null,
          refs,
          state: states[key] ?? "open",
        })
      }
    }
    gaps.sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || SECTIONS.indexOf(a.section) - SECTIONS.indexOf(b.section))
    const open = gaps.filter((g) => g.state === "open")
    projects.push({
      id: p.id,
      name: p.name,
      kind: p.kind,
      group: meta.group,
      clientTag: meta.clientTag,
      repo: p.repo,
      platforms: p.platforms ?? [],
      stack: p.stack ?? "",
      gaps,
      open: open.length,
      importantOpen: open.filter((g) => g.priority === "important").length,
    })
  }

  const missingEverywhere: Everywhere[] = []
  for (const section of SECTIONS) {
    for (const [feature, def] of Object.entries(FEATURES[section])) {
      if (def.priority === "fit") continue
      const applies = inventory.projects.filter((p) => p[section]?.[feature] && p[section]?.[feature]?.v !== "n/a")
      if (applies.length && !applies.some((p) => p[section]?.[feature]?.v === "yes")) {
        missingEverywhere.push({ section, sectionLabel: SECTION_LABEL[section], feature, label: def.label, priority: def.priority })
      }
    }
  }
  missingEverywhere.sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority])

  return { checkedOn: inventory.checkedOn, projects, missingEverywhere }
}

/** Checks a state change from the admin page; returns the key, or an error message. */
export function validStateChange(inventory: Inventory, body: Record<string, unknown>): { key: string; state: GapState } | { error: string } {
  const key = typeof body.key === "string" ? body.key : ""
  const state = body.state
  if (state !== "open" && state !== "done" && state !== "skip") return { error: "State must be open, done or skip." }
  const m = /^([a-z0-9-]+)\|(ops|web|mobile)\.([a-z0-9_]+)$/.exec(key)
  if (!m) return { error: "Unknown gap." }
  const [, projectId, section, feature] = m as unknown as [string, string, Section, string]
  if (!inventory.projects.some((p) => p.id === projectId) || !FEATURES[section]?.[feature]) return { error: "Unknown gap." }
  return { key, state }
}

const VALUES = new Set(["yes", "partial", "no", "n/a"])
const MAX_PROJECTS = 60

function text(x: unknown, max: number): x is string {
  return typeof x === "string" && x.length <= max
}

/** Checks an uploaded inventory file. Returns it cleaned, or the first problem. */
export function parseInventory(raw: unknown): Inventory | { error: string } {
  if (!raw || typeof raw !== "object") return { error: "The file isn't an inventory." }
  const r = raw as Record<string, unknown>
  if (!text(r.checkedOn, 10) || !/^\d{4}-\d{2}-\d{2}$/.test(r.checkedOn)) return { error: "checkedOn must be a date like 2026-12-21." }
  if (!Array.isArray(r.projects) || r.projects.length === 0 || r.projects.length > MAX_PROJECTS) {
    return { error: `projects must list 1 to ${MAX_PROJECTS} projects.` }
  }
  const ids = new Set<string>()
  const projects: InventoryProject[] = []
  for (const item of r.projects as unknown[]) {
    const p = (item ?? {}) as Record<string, unknown>
    if (!text(p.id, 60) || !/^[a-z0-9-]+$/.test(p.id) || ids.has(p.id)) return { error: "Each project needs a unique id of lowercase letters, digits and dashes." }
    ids.add(p.id)
    if (!text(p.name, 80) || !p.name.trim()) return { error: `${p.id}: name is missing.` }
    if (p.kind !== "website" && p.kind !== "app") return { error: `${p.id}: kind must be website or app.` }
    if (!text(p.repo, 120)) return { error: `${p.id}: repo is missing.` }
    const out: InventoryProject = { id: p.id, name: p.name, kind: p.kind, repo: p.repo }
    if (Array.isArray(p.platforms)) out.platforms = p.platforms.filter((x): x is string => text(x, 20)).slice(0, 5)
    if (text(p.stack, 300)) out.stack = p.stack
    for (const section of SECTIONS) {
      const sec = p[section]
      if (sec === undefined) continue
      if (!sec || typeof sec !== "object") return { error: `${p.id}: ${section} must be an object.` }
      const entries: Record<string, Entry> = {}
      for (const [k, e] of Object.entries(sec as Record<string, unknown>)) {
        const entry = (e ?? {}) as Record<string, unknown>
        if (!/^[a-z0-9_]+$/.test(k) || !text(entry.v, 10) || !VALUES.has(entry.v) || !text(entry.e ?? "", 400)) {
          return { error: `${p.id}: ${section}.${k} needs v (yes, partial, no or n/a) and a short e.` }
        }
        entries[k] = { v: entry.v as Value, e: (entry.e as string | undefined) ?? "" }
      }
      out[section] = entries
    }
    projects.push(out)
  }
  const notes: Record<string, string> = {}
  if (r.notes && typeof r.notes === "object") {
    for (const [k, v] of Object.entries(r.notes as Record<string, unknown>)) if (text(v, 400) && k.length <= 120) notes[k] = v
  }
  return { checkedOn: r.checkedOn, projects, notes }
}
