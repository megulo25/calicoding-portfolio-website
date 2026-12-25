"use client"

import { createContext, useContext, useEffect, useMemo, useState } from "react"
import { CLIENT_ICONS, initials } from "@/data/client-costs"
import { withBasePath } from "@/lib/utils"
import { api } from "./api"

// Mirrors worker/gaps/compute.ts. The inventory stays in admin storage (ADMIN_KV), behind sign-in.
type Priority = "important" | "recommended" | "fit"
type GapState = "open" | "done" | "skip"

interface GapRef {
  id: string
  name: string
  how: string
}

interface Gap {
  key: string
  section: "ops" | "web" | "mobile"
  sectionLabel: string
  feature: string
  label: string
  priority: Priority
  has: "no" | "partial"
  now: string | null
  note: string | null
  refs: GapRef[]
  state: GapState
  firstSeen: string | null
  isNew: boolean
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

interface Everywhere {
  section: string
  sectionLabel: string
  feature: string
  label: string
  priority: Priority
}

export interface GapsReport {
  checkedOn: string
  projects: ProjectGaps[]
  missingEverywhere: Everywhere[]
}

const PRIORITY_LABEL: Record<Priority, string> = {
  important: "Important",
  recommended: "Recommended",
  fit: "Check it fits this client",
}

const PRIORITY_DOT: Record<Priority, string> = {
  important: "bg-red-500",
  recommended: "bg-amber-500",
  fit: "bg-ink-faint",
}

type Filter = "all" | "new" | "websites" | "apps" | "own" | "important"

const FILTERS: Array<{ id: Filter; label: string; test: (p: ProjectGaps) => boolean }> = [
  { id: "all", label: "All", test: () => true },
  { id: "new", label: "New gaps", test: (p) => p.gaps.some((g) => g.isNew && g.state === "open") },
  { id: "websites", label: "Client websites", test: (p) => p.group === "client" && p.kind === "website" },
  { id: "apps", label: "Client apps", test: (p) => p.group === "client" && p.kind === "app" },
  { id: "own", label: "My own apps", test: (p) => p.group === "own" },
  { id: "important", label: "Has important gaps", test: (p) => p.importantOpen > 0 },
]

const PLATFORM_LABEL: Record<string, string> = { web: "web", ios: "iOS", android: "Android" }

function longDate(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
}

function focusProject(id: string) {
  const el = document.getElementById(`gaps-${id}`)
  if (!el) return
  el.scrollIntoView({ behavior: "smooth", block: "start" })
  el.classList.add("ring-2", "ring-accent")
  window.setTimeout(() => el.classList.remove("ring-2", "ring-accent"), 1600)
}

// What the PR agent (tools/pr-agent) did with a gap. Mirrors worker/agent.ts Claim.
interface AgentClaim {
  state: "open" | "merged" | "closed" | "blocked" | "failed"
  pr: string | null
  note: string
  at: string
}

const AgentContext = createContext<{ claims: Record<string, AgentClaim>; onClear: (key: string) => void }>({
  claims: {},
  onClear: () => {},
})

export function GapsTab() {
  const [report, setReport] = useState<GapsReport | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>("all")
  const [busy, setBusy] = useState<string | null>(null)
  const [claims, setClaims] = useState<Record<string, AgentClaim>>({})

  useEffect(() => {
    // The PR agent's pull requests, shown on their gaps. Not needed for the rest of the tab.
    api<{ claims: Record<string, AgentClaim> }>("/agent/claims").then(
      (data) => setClaims(data.claims),
      () => {},
    )
  }, [])

  async function clearClaim(key: string) {
    setError(null)
    try {
      setClaims((await api<{ claims: Record<string, AgentClaim> }>("/agent/clear", { method: "POST", body: { key } })).claims)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that.")
    }
  }

  useEffect(() => {
    let alive = true
    api<GapsReport>("/gaps").then(
      (data) => {
        if (!alive) return
        setReport(data)
        // #gaps/<project> (from a Pulse client card) jumps to that project.
        const target = window.location.hash.slice(1).split("/")[1]
        if (target) window.setTimeout(() => focusProject(target), 50)
      },
      (err: unknown) => alive && setError(err instanceof Error ? err.message : "Couldn't load the gaps."),
    )
    return () => {
      alive = false
    }
  }, [])

  async function mark(key: string, state: GapState) {
    setBusy(key)
    setError(null)
    try {
      setReport(await api<GapsReport>("/gaps/state", { method: "POST", body: { key, state } }))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that.")
    } finally {
      setBusy(null)
    }
  }

  const totals = useMemo(() => {
    const ps = report?.projects ?? []
    return {
      open: ps.reduce((n, p) => n + p.open, 0),
      important: ps.reduce((n, p) => n + p.importantOpen, 0),
      withGaps: ps.filter((p) => p.open > 0).length,
      fresh: ps.reduce((n, p) => n + p.gaps.filter((g) => g.isNew && g.state === "open").length, 0),
    }
  }, [report])

  if (!report) {
    return error ? (
      <p role="alert" className="text-sm text-red-600 dark:text-red-400">
        {error}
      </p>
    ) : (
      <p className="text-sm text-ink-muted">Loading…</p>
    )
  }

  if (report.projects.length === 0) {
    return (
      <section className="max-w-2xl space-y-3">
        <h2 className="text-xl">Feature gaps</h2>
        <p className="text-sm text-ink-muted">
          No inventory yet. Upload the inventory file (inventory.json) to see what each client project is missing. It&rsquo;s kept
          in the admin storage only, never in the site&rsquo;s public repo.
        </p>
        {error && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
        <UploadInventory label="Upload inventory.json" onDone={setReport} onError={setError} />
      </section>
    )
  }

  const active = FILTERS.find((f) => f.id === filter) ?? FILTERS[0]!
  const shown = report.projects.filter(active.test).sort((a, b) => b.importantOpen - a.importantOpen || b.open - a.open)

  return (
    <AgentContext.Provider value={{ claims, onClear: clearClaim }}>
    <div className="space-y-8">
      <section>
        <h2 className="text-xl">Feature gaps</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink-muted">
          Features that at least one project has and another is missing, front end and back end. Each gap names the project
          that already has it, so you can copy it from there. A gap drops off once its project has the feature, and one
          you mark &ldquo;Not for this project&rdquo; stays hidden here and in alerts. Checked against each repo&rsquo;s main
          branch on {longDate(report.checkedOn)}.
        </p>
        <div className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-sm">
          <p>
            <span className="text-2xl font-medium">{totals.open}</span> <span className="text-ink-muted">open gaps</span>
          </p>
          <p>
            <span className="text-2xl font-medium text-red-600 dark:text-red-400">{totals.important}</span>{" "}
            <span className="text-ink-muted">important</span>
          </p>
          {totals.fresh > 0 && (
            <p>
              <span className="text-2xl font-medium text-accent">{totals.fresh}</span> <span className="text-ink-muted">new</span>
            </p>
          )}
          <p>
            <span className="text-2xl font-medium">{totals.withGaps}</span>{" "}
            <span className="text-ink-muted">of {report.projects.length} projects</span>
          </p>
        </div>
        {error && (
          <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          {FILTERS.map((f) => {
            const n = report.projects.filter(f.test).length
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={`rounded-full border px-3 py-1 text-sm ${
                  filter === f.id ? "border-ink bg-ink text-bg" : "border-line text-ink-muted hover:text-ink"
                }`}
              >
                {f.label} <span className="opacity-70">{n}</span>
              </button>
            )
          })}
        </div>
      </section>

      <ul className="grid items-start gap-4 lg:grid-cols-2">
        {shown.map((p) => (
          <li key={p.id}>
            <ProjectCard project={p} busy={busy} onMark={mark} />
          </li>
        ))}
      </ul>

      {report.missingEverywhere.length > 0 && (
        <section className="rounded-[var(--radius-lg)] border border-line bg-surface p-5">
          <h3 className="text-lg font-medium">Not on any project yet</h3>
          <p className="mt-1 text-sm text-ink-muted">No project has these, so there&rsquo;s nothing to copy from. Worth adding once and reusing.</p>
          <ul className="mt-3 space-y-1.5 text-sm">
            {report.missingEverywhere.map((m) => (
              <li key={`${m.section}.${m.feature}`} className="flex items-start gap-2">
                <span aria-hidden="true" className={`mt-1.5 size-2 shrink-0 rounded-full ${PRIORITY_DOT[m.priority]}`} />
                <span>
                  {m.label} <span className="text-ink-faint">· {m.sectionLabel}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <UploadInventory label="Replace the inventory from a file" onDone={setReport} onError={setError} quiet />
    </div>
    </AgentContext.Provider>
  )
}

function UploadInventory({
  label,
  quiet,
  onDone,
  onError,
}: {
  label: string
  quiet?: boolean
  onDone: (r: GapsReport) => void
  onError: (message: string | null) => void
}) {
  const [busy, setBusy] = useState(false)

  async function pick(file: File) {
    setBusy(true)
    onError(null)
    try {
      const body = JSON.parse(await file.text()) as unknown
      onDone(await api<GapsReport>("/gaps/inventory", { method: "PUT", body }))
    } catch (err) {
      onError(err instanceof SyntaxError ? "That file isn't valid JSON." : err instanceof Error ? err.message : "Couldn't upload that.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <label className={quiet ? "inline-block text-sm text-ink-muted underline underline-offset-4 hover:text-ink" : "btn btn-primary inline-block cursor-pointer"}>
      {busy ? "Uploading…" : label}
      <input
        type="file"
        accept="application/json,.json"
        className="sr-only"
        disabled={busy}
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ""
          if (f) void pick(f)
        }}
      />
    </label>
  )
}

function ProjectCard({
  project: p,
  busy,
  onMark,
}: {
  project: ProjectGaps
  busy: string | null
  onMark: (key: string, state: GapState) => void
}) {
  const [showFit, setShowFit] = useState(false)
  const [showClosed, setShowClosed] = useState(false)
  const open = p.gaps.filter((g) => g.state === "open")
  const closed = p.gaps.filter((g) => g.state !== "open")
  const fitCount = open.filter((g) => g.priority === "fit").length
  const icon = CLIENT_ICONS[p.clientTag ?? p.id]
  const kind = p.kind === "website" ? "Website" : "App"
  const platforms = p.platforms.map((x) => PLATFORM_LABEL[x] ?? x).join(", ")
  const tone = p.importantOpen > 0 ? "border-l-red-500" : p.open > 0 ? "border-l-amber-500" : "border-l-emerald-500"

  return (
    <article id={`gaps-${p.id}`} className={`scroll-mt-6 overflow-hidden rounded-[var(--radius-lg)] border border-l-4 border-line bg-surface transition-shadow ${tone}`}>
      <header className="flex items-start gap-4 p-5">
        {icon ? (
          // eslint-disable-next-line @next/next/no-img-element -- static export: tiny local icons
          <img src={withBasePath(icon)} alt="" width={40} height={40} className="size-10 shrink-0 rounded-[10px] object-contain" />
        ) : (
          <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full border border-line bg-surface-2 text-sm font-semibold text-ink-muted">
            {initials(p.name)}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-medium">{p.name}</h3>
          <p className="mt-0.5 text-sm text-ink-muted">
            {kind}
            {platforms && ` · ${platforms}`} · {p.repo.split("/")[1]}
          </p>
        </div>
        <div className="text-right text-sm">
          <p className="text-2xl font-medium">{p.open}</p>
          <p className="text-ink-muted">{p.importantOpen ? `${p.importantOpen} important` : "to add"}</p>
        </div>
      </header>

      <div className="border-t border-line px-5 py-4">
        {open.length === 0 ? (
          <p className="text-sm text-ink-muted">Nothing missing that another project has.</p>
        ) : (
          (["important", "recommended", "fit"] as const).map((priority) => {
            const list = open.filter((g) => g.priority === priority)
            if (!list.length) return null
            if (priority === "fit" && !showFit) {
              return (
                <button key={priority} type="button" className="mt-1 text-sm text-accent underline underline-offset-4" onClick={() => setShowFit(true)}>
                  Show {fitCount} more to check against this client&rsquo;s needs
                </button>
              )
            }
            return (
              <div key={priority} className="mb-4 last:mb-0">
                <h4 className="eyebrow flex items-center gap-2">
                  <span aria-hidden="true" className={`size-2 rounded-full ${PRIORITY_DOT[priority]}`} />
                  {PRIORITY_LABEL[priority]} · {list.length}
                </h4>
                <ul className="mt-2 space-y-3 text-sm">
                  {list.map((g) => (
                    <GapItem key={g.key} gap={g} busy={busy === g.key} onMark={onMark} />
                  ))}
                </ul>
              </div>
            )
          })
        )}
        {closed.length > 0 && (
          <div className="mt-4 border-t border-line pt-3">
            <button type="button" className="text-sm text-ink-muted underline underline-offset-4 hover:text-ink" onClick={() => setShowClosed(!showClosed)}>
              {showClosed ? "Hide" : "Show"} {closed.length} done or not for this project
            </button>
            {showClosed && (
              <ul className="mt-2 space-y-1.5 text-sm">
                {closed.map((g) => (
                  <li key={g.key} className="flex items-center justify-between gap-3">
                    <span className="text-ink-muted">
                      <span className="line-through">{g.label}</span> · {g.state === "done" ? "done" : "not for this project"}
                    </span>
                    <button
                      type="button"
                      disabled={busy === g.key}
                      onClick={() => onMark(g.key, "open")}
                      className="shrink-0 text-ink-muted underline underline-offset-4 hover:text-ink"
                    >
                      Undo
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </article>
  )
}

function GapItem({ gap: g, busy, onMark }: { gap: Gap; busy: boolean; onMark: (key: string, state: GapState) => void }) {
  const [more, setMore] = useState(false)
  const refs = g.refs.slice(0, 3)
  return (
    <li>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p>
            {g.label}
            {g.isNew && <span className="ml-2 rounded-full bg-accent px-1.5 py-0.5 text-xs text-bg">New</span>}
            {g.has === "partial" && <span className="ml-2 rounded-full border border-line px-1.5 py-0.5 text-xs text-ink-muted">partly</span>}
            <span className="text-ink-faint"> · {g.sectionLabel}</span>
          </p>
          <p className="mt-0.5 text-ink-muted">
            Has it:{" "}
            {refs.map((r, i) => (
              <span key={r.id}>
                {i > 0 && ", "}
                <button type="button" title={r.how} onClick={() => focusProject(r.id)} className="text-accent underline-offset-4 hover:underline">
                  {r.name}
                </button>
              </span>
            ))}
            {g.refs.length > refs.length && ` and ${g.refs.length - refs.length} more`}
            {" · "}
            <button type="button" className="underline underline-offset-4 hover:text-ink" aria-expanded={more} onClick={() => setMore(!more)}>
              {more ? "less" : "details"}
            </button>
          </p>
          {g.note && <p className="mt-1 text-ink">{g.note}</p>}
          <AgentLine gapKey={g.key} />
          {more && (
            <div className="mt-2 space-y-1 rounded-[var(--radius-md)] bg-surface-2 p-3 text-xs text-ink-muted">
              {g.now && (
                <p>
                  <span className="font-medium text-ink">Now:</span> {g.now}
                </p>
              )}
              {g.refs.map((r) => (
                <p key={r.id}>
                  <span className="font-medium text-ink">{r.name}:</span> {r.how}
                </p>
              ))}
            </div>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5 text-xs sm:flex-row">
          <button type="button" disabled={busy} onClick={() => onMark(g.key, "done")} className="rounded-full border border-line px-2.5 py-1 hover:border-ink">
            Done
          </button>
          <button type="button" disabled={busy} onClick={() => onMark(g.key, "skip")} className="rounded-full border border-line px-2.5 py-1 text-ink-muted hover:border-ink hover:text-ink">
            Not for this project
          </button>
        </div>
      </div>
    </li>
  )
}

const CLAIM_LABEL: Record<AgentClaim["state"], string> = {
  open: "Pull request open for your review",
  merged: "Pull request merged",
  closed: "Pull request closed without merging",
  blocked: "The PR agent needs something from you",
  failed: "The PR agent's try didn't work; it tries again next week",
}

/** What the PR agent did with this gap, if anything. */
function AgentLine({ gapKey }: { gapKey: string }) {
  const { claims, onClear } = useContext(AgentContext)
  const claim = claims[`gap:${gapKey}`]
  if (!claim) return null
  const tone = claim.state === "blocked" || claim.state === "failed" ? "text-amber-700 dark:text-amber-400" : "text-ink"
  return (
    <p className={`mt-1 ${tone}`}>
      {claim.pr ? (
        <a href={claim.pr} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-4">
          {CLAIM_LABEL[claim.state]}
        </a>
      ) : (
        CLAIM_LABEL[claim.state]
      )}
      {claim.note && <span className="text-ink-muted">: {claim.note}</span>}
      {claim.state !== "open" && claim.state !== "merged" && (
        <>
          {" · "}
          <button type="button" className="underline underline-offset-4 hover:text-ink" onClick={() => onClear(`gap:${gapKey}`)}>
            Let it try again
          </button>
        </>
      )}
    </p>
  )
}
