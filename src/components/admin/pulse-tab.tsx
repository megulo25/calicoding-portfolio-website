"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { findSecrets, stripBoard, type SecretHit } from "@/data/secrets"
import { CLIENT_ICONS, COST_CLIENTS, COST_CLIENT_NOTES, costClientFor, initials } from "@/data/client-costs"
import { withBasePath } from "@/lib/utils"
import type { GapsReport, ProjectGaps } from "./gaps-tab"
import { api, type CostsReport } from "./api"
import {
  STAGE_LABEL,
  TYPE_LABEL,
  type PulseAsk,
  type PulseBlocker,
  type PulseData,
  type PulseProject,
  type PulseTask,
  type PulseWork,
} from "./pulse-types"

// Pulse: what every client needs, at a glance. One card per client: its AWS
// cost (from Cost Explorer, by the "Client" tag) and, below it, everything
// open across its projects as a to-do list.
//
// Pulse: what every client project needs, at a glance. Agents keep it up to
// date with the `pulse` command on the Mac; this page only reads it, plus three
// things that are yours to do here: tick off something an agent asked of you,
// and add or archive a task for all projects. You can also load the whole
// board from a pulse.json file.

const LIVE_MS = 10 * 60 * 1000 // "working now" = updated in the last 10 minutes
const QUIET_MS = 3 * 60 * 60 * 1000 // active but silent for 3 hours
// Each check is one admin request; every 3 minutes keeps the admin well inside the free plan.
const POLL_MS = 3 * 60 * 1000

const OPEN_WORK = new Set(["active", "waiting", "paused"])

function ago(iso: string, now: number): string {
  const s = Math.max(0, (now - Date.parse(iso)) / 1000)
  if (!Number.isFinite(s)) return ""
  if (s < 90) return "just now"
  if (s < 3600) return `${Math.round(s / 60)}m ago`
  if (s < 86400) return `${Math.round(s / 3600)}h ago`
  return `${Math.round(s / 86400)}d ago`
}

function todayISO(now: number): string {
  const d = new Date(now)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

function daysWaiting(b: PulseBlocker, now: number): number {
  const from = (b.sentAt || b.createdAt).slice(0, 10)
  const days = Math.round((Date.parse(todayISO(now)) - Date.parse(from)) / 86400000)
  return Number.isFinite(days) ? Math.max(0, days) : 0
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`
}

function taskApplies(t: PulseTask, p: PulseProject): boolean {
  return t.status === "open" && (t.kind === "all" || t.kind === p.type) && (t.includeNew || t.appliesTo.includes(p.id))
}

type Tone = "you" | "waiting" | "live" | "calm"

interface ProjectView {
  project: PulseProject
  asks: PulseAsk[]
  work: PulseWork[]
  live: PulseWork[]
  blockers: PulseBlocker[]
  due: PulseBlocker[]
  tasks: PulseTask[]
  lastAt: string
  score: number
  tone: Tone
  headline: string
  next: string
}

function contactName(p: PulseProject, b: PulseBlocker): string {
  return p.contacts.find((c) => c.id === b.contactId)?.name ?? "the client"
}

function buildView(d: PulseData, p: PulseProject, now: number): ProjectView {
  const asks = d.asks.filter((a) => a.status === "open" && a.projectId === p.id)
  const work = d.work
    .filter((w) => OPEN_WORK.has(w.status) && w.projectId === p.id)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const live = work.filter((w) => w.status === "active" && now - Date.parse(w.updatedAt) < LIVE_MS)
  const blockers = p.blockers.filter((b) => b.status === "open").sort((a, b) => daysWaiting(b, now) - daysWaiting(a, now))
  const due = blockers.filter((b) => daysWaiting(b, now) >= (d.settings.followUpAfterDays || 3))
  const tasks = d.tasks.filter((t) => taskApplies(t, p) && !t.results[p.id])
  const lastAt =
    d.activity.filter((a) => a.projectId === p.id).reduce((m, a) => (a.at > m ? a.at : m), "") || p.updatedAt || ""
  const ageDays = lastAt ? (now - Date.parse(lastAt)) / 86400000 : 99
  const active = work.filter((w) => w.status === "active").length
  const paused = work.filter((w) => w.status === "paused" || w.leftOff).length
  const score =
    asks.length * 100 +
    due.length * 40 +
    live.length * 30 +
    active * 10 +
    blockers.length * 15 +
    paused * 5 +
    Math.min(tasks.length, 3) * 2 +
    Math.max(0, 20 - ageDays * 3)

  // One plain sentence for the most important thing, then what comes next.
  let tone: Tone = "calm"
  let headline: string
  const firstBlocker = blockers[0]
  const firstWork = work[0]
  if (asks[0]) {
    tone = "you"
    headline = `Needs you: ${asks[0].text}`
  } else if (firstBlocker) {
    tone = "waiting"
    const days = daysWaiting(firstBlocker, now)
    headline = `${due.length ? "Follow up with" : "Waiting on"} ${contactName(p, firstBlocker)}: ${firstBlocker.need} (${plural(days, "day")})`
  } else if (live[0]) {
    tone = "live"
    headline = `An agent is working on it now: ${live[0].title}`
  } else if (firstWork?.status === "paused" || firstWork?.leftOff) {
    headline = `Left off: ${firstWork.leftOff || firstWork.title}`
  } else if (firstWork) {
    headline = `In progress: ${firstWork.title}`
  } else if (tasks[0]) {
    headline = `To do: ${tasks[0].title}`
  } else {
    headline = p.statusNote || "Nothing open right now."
  }

  let next = ""
  if (firstWork?.nextStep) next = `Next: ${firstWork.nextStep}`
  else if (firstWork?.latest) next = `Latest: ${firstWork.latest}`
  else if (p.statusNote && headline !== p.statusNote) next = p.statusNote

  return { project: p, asks, work, live, blockers, due, tasks, lastAt, score, tone, headline, next }
}

const TONE_BORDER: Record<Tone, string> = {
  you: "border-l-accent",
  waiting: "border-l-amber-500",
  live: "border-l-positive",
  calm: "border-l-line",
}

const TONE_TEXT: Record<Tone, string> = {
  you: "text-accent",
  waiting: "text-amber-700 dark:text-amber-400",
  live: "text-positive",
  calm: "",
}

type Filter = "all" | "you" | "waiting" | "working" | "quiet"
const FILTERS: Array<{ id: Filter; label: string; test: (v: ProjectView) => boolean }> = [
  { id: "all", label: "All", test: () => true },
  { id: "you", label: "Needs you", test: (v) => v.asks.length > 0 },
  { id: "waiting", label: "Waiting on client", test: (v) => v.blockers.length > 0 },
  { id: "working", label: "Being worked on", test: (v) => v.work.length > 0 },
  { id: "quiet", label: "Nothing open", test: (v) => !v.asks.length && !v.blockers.length && !v.work.length },
]

export function PulseTab() {
  const [data, setData] = useState<PulseData | null>(null)
  const [version, setVersion] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>("all")
  const [query, setQuery] = useState("")
  const [open, setOpen] = useState<string | null>(null)

  const [now, setNow] = useState(() => Date.now())
  const [costs, setCosts] = useState<CostsReport | null>(null)
  const [costsBusy, setCostsBusy] = useState(true) // the first load starts with the tab
  const [gaps, setGaps] = useState<GapsReport | null>(null)

  useEffect(() => {
    // Feature gaps per client, for the line on each card. Best effort: the cards work without it.
    api<GapsReport>("/gaps").then(setGaps, () => setGaps(null))
  }, [])

  const fetchCosts = useCallback(
    (refresh: boolean) =>
      api<CostsReport>(`/costs${refresh ? "?refresh=1" : ""}`)
        .then(setCosts, (e: unknown) =>
          setCosts({
            configured: true,
            currency: "USD",
            months: [],
            fetchedAt: null,
            cached: false,
            refreshAfter: null,
            error: e instanceof Error ? e.message : "Couldn't load AWS costs.",
          }),
        )
        .finally(() => setCostsBusy(false)),
    [],
  )

  const loadCosts = useCallback(
    (refresh: boolean) => {
      setCostsBusy(true)
      return fetchCosts(refresh)
    },
    [fetchCosts],
  )

  useEffect(() => {
    // Served from the Worker's cache for hours, so opening the tab costs nothing extra.
    void fetchCosts(false)
  }, [fetchCosts])

  const fetchBoard = useCallback(
    () =>
      api<{ data: PulseData; version: number }>("/pulse").then(
        (res) => {
          setData(res.data)
          setVersion(res.version)
          setNow(Date.now())
          setError(null)
        },
        (e: unknown) => setError(e instanceof Error ? e.message : "Couldn't load Pulse."),
      ),
    [],
  )

  useEffect(() => {
    let alive = true
    api<{ data: PulseData; version: number }>("/pulse").then(
      (res) => {
        if (!alive) return
        setData(res.data)
        setVersion(res.version)
      },
      (e: unknown) => alive && setError(e instanceof Error ? e.message : "Couldn't load Pulse."),
    )
    return () => {
      alive = false
    }
  }, [])

  // Agents write all day: check for changes while the tab is open, and keep
  // "3m ago" and "working now" current.
  useEffect(() => {
    const timer = setInterval(async () => {
      if (document.hidden) return
      setNow(Date.now())
      try {
        const res = await api<{ version: number }>("/pulse/version")
        if (res.version !== version) await fetchBoard()
      } catch {
        // The next tick tries again.
      }
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [version, fetchBoard])

  async function act(action: string, args: Record<string, unknown>): Promise<boolean> {
    try {
      await api("/pulse/action", { method: "POST", body: { action, ...args } })
      await fetchBoard()
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't save.")
      return false
    }
  }

  const views = useMemo(
    () => (data ? data.projects.map((p) => buildView(data, p, now)).sort((a, b) => b.score - a.score || b.lastAt.localeCompare(a.lastAt)) : []),
    [data, now],
  )
  const clients = useMemo(() => groupClients(views, costs), [views, costs])

  if (!data) {
    return error ? (
      <p role="alert" className="text-sm text-red-600 dark:text-red-400">
        {error}
      </p>
    ) : (
      <p className="text-sm text-ink-muted">Loading…</p>
    )
  }

  const asks = views.flatMap((v) => v.asks.map((a) => ({ ask: a, project: v.project })))
  const waiting = views.reduce((n, v) => n + v.blockers.length, 0)
  const due = views.reduce((n, v) => n + v.due.length, 0)
  const working = views.reduce((n, v) => n + v.live.length, 0)
  const openTasks = data.tasks.filter((t) => t.status === "open")
  const q = query.trim().toLowerCase()
  const activeFilter = FILTERS.find((f) => f.id === filter) ?? FILTERS[0]!
  const shown = clients.filter(
    (c) =>
      clientMatches(c, activeFilter) &&
      (!q ||
        c.label.toLowerCase().includes(q) ||
        c.views.some((v) => v.project.name.toLowerCase().includes(q) || v.project.client.toLowerCase().includes(q))),
  )

  return (
    <div className="space-y-12">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Count label="Need you" value={asks.length} tone={asks.length ? "you" : "calm"} />
        <Count
          label={due ? `Waiting on clients, ${due} due for a follow-up` : "Waiting on clients"}
          value={waiting}
          tone={waiting ? "waiting" : "calm"}
        />
        <Count label="Agents working now" value={working} tone={working ? "live" : "calm"} />
        <Count label="Client projects" value={views.length} tone="calm" />
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      <AwsSummary costs={costs} busy={costsBusy} now={now} onRefresh={() => loadCosts(true)} />

      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl">Clients</h2>
            <p className="mt-1 text-sm text-ink-muted">AWS cost on top, then everything open across the client&rsquo;s projects.</p>
          </div>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search clients or projects"
            aria-label="Search clients or projects"
            className="w-full max-w-xs rounded-[var(--radius-md)] border border-line bg-bg px-3 py-2 text-sm focus:border-accent focus:outline-none"
          />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {FILTERS.map((f) => {
            const n = clients.filter((c) => clientMatches(c, f)).length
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

        {views.length === 0 ? (
          <EmptyBoard onUploaded={fetchBoard} />
        ) : shown.length === 0 ? (
          <p className="mt-6 text-sm text-ink-muted">No clients match.</p>
        ) : (
          <ul className="mt-6 grid items-start gap-4 lg:grid-cols-2">
            {shown.map((c) => (
              <li key={c.key}>
                <ClientCard
                  client={c}
                  data={data}
                  costs={costs}
                  gaps={gaps?.projects.filter((g) => g.clientTag !== null && g.clientTag === c.awsKey) ?? []}
                  now={now}
                  open={open}
                  onToggle={(id) => setOpen(open === id ? null : id)}
                  onAct={act}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <TasksSection data={data} tasks={openTasks} onAct={act} />

      <section>
        <h2 className="text-xl">Latest activity</h2>
        <ul className="mt-4 space-y-2">
          {[...data.activity]
            .sort((a, b) => b.at.localeCompare(a.at))
            .slice(0, 12)
            .map((a) => (
              <li key={a.id} className="flex gap-3 text-sm">
                <span className="w-16 shrink-0 text-ink-faint">{ago(a.at, now)}</span>
                <span className="min-w-0">
                  <span className="text-ink-muted">{data.projects.find((p) => p.id === a.projectId)?.name ?? "All projects"} · </span>
                  {a.text}
                  <span className="text-ink-faint"> · {a.agent}</span>
                </span>
              </li>
            ))}
        </ul>
      </section>

      {views.length > 0 && (
        <details className="rounded-[var(--radius-lg)] border border-line bg-surface p-4 text-sm">
          <summary className="cursor-pointer font-medium">Replace the board from a file</summary>
          <div className="mt-3">
            <UploadBoard hasProjects onUploaded={fetchBoard} />
          </div>
        </details>
      )}

      <TerminalSetup />
    </div>
  )
}

function Count({ label, value, tone }: { label: string; value: number; tone: Tone }) {
  return (
    <div className="rounded-[var(--radius-lg)] border border-line bg-surface px-4 py-3">
      <p className={`text-2xl font-semibold ${value > 0 ? TONE_TEXT[tone] : ""}`}>{value}</p>
      <p className="text-sm text-ink-muted">{label}</p>
    </div>
  )
}

/** One project inside a client card: a line you can open for the full picture. */
function ProjectRow({
  view: v,
  data,
  now,
  expanded,
  onToggle,
}: {
  view: ProjectView
  data: PulseData
  now: number
  expanded: boolean
  onToggle: () => void
}) {
  const p = v.project
  return (
    <div>
      <button type="button" onClick={onToggle} aria-expanded={expanded} className="flex w-full items-start gap-3 px-5 py-3 text-left hover:bg-surface-2/60">
        <span aria-hidden="true" className={`mt-1 text-xs text-ink-faint transition-transform ${expanded ? "rotate-90" : ""}`}>
          ▶
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-medium">{p.name}</span>
            <span className="text-xs text-ink-muted">
              {[STAGE_LABEL[p.stage], TYPE_LABEL[p.type]].filter(Boolean).join(" · ")}
              {v.lastAt && ` · updated ${ago(v.lastAt, now)}`}
            </span>
          </span>
          <span className={`mt-0.5 block text-sm ${v.tone === "calm" ? "text-ink-muted" : TONE_TEXT[v.tone]}`}>{v.headline}</span>
        </span>
      </button>

      {expanded && (
        <div className="space-y-6 border-t border-line px-5 py-5 text-sm">
          {v.work.length > 0 && (
            <Detail title="In progress">
              {v.work.map((w) => {
                const live = w.status === "active" && now - Date.parse(w.updatedAt) < LIVE_MS
                const quiet = w.status === "active" && now - Date.parse(w.updatedAt) > QUIET_MS
                return (
                  <li key={w.id}>
                    <p className="font-medium">
                      {live && <span className="mr-1.5 inline-block size-2 rounded-full bg-positive align-middle" aria-label="Working now" />}
                      {w.title}
                    </p>
                    <p className="text-ink-muted">
                      {w.agent} · {w.status === "paused" ? "paused" : w.status === "waiting" ? "waiting on the client" : "updated"} {ago(w.updatedAt, now)}
                      {quiet && <span className="text-amber-700 dark:text-amber-400"> · no update for a while</span>}
                    </p>
                    {w.latest && <p className="mt-1">Latest: {w.latest}</p>}
                    {w.leftOff && <p className="mt-1">Left off: {w.leftOff}</p>}
                    {w.nextStep && <p className="mt-1">Next: {w.nextStep}</p>}
                    {w.context && <p className="mt-1 text-ink-muted">Background: {w.context}</p>}
                  </li>
                )
              })}
            </Detail>
          )}
          {v.blockers.length > 0 && (
            <Detail title="Waiting on the client">
              {v.blockers.map((b) => (
                <li key={b.id}>
                  {b.need} <span className="text-ink-muted">· {contactName(p, b)}, {plural(daysWaiting(b, now), "day")}</span>
                  {v.due.includes(b) && <span className="text-amber-700 dark:text-amber-400"> · time to follow up</span>}
                </li>
              ))}
            </Detail>
          )}
          {v.tasks.length > 0 && (
            <Detail title="Tasks for all projects, still to do here">
              {v.tasks.map((t) => (
                <li key={t.id}>{t.title}</li>
              ))}
            </Detail>
          )}
          <Detail title="History">
            {data.activity
              .filter((a) => a.projectId === p.id)
              .sort((a, b) => b.at.localeCompare(a.at))
              .slice(0, 8)
              .map((a) => (
                <li key={a.id} className="text-ink-muted">
                  <span className="text-ink-faint">{ago(a.at, now)}</span> · {a.text} · {a.agent}
                </li>
              ))}
          </Detail>
          {p.url && (
            <p>
              <a href={p.url} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-4">
                Open {p.url.replace(/^https?:\/\//, "")}
              </a>
            </p>
          )}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- Client cards

const TONE_RANK: Record<Tone, number> = { you: 3, waiting: 2, live: 1, calm: 0 }

interface ClientView {
  key: string
  label: string
  /** The AWS Client tag, or null when the client isn't on AWS. */
  awsKey: string | null
  /** Path of the client's icon, if there is one. */
  icon: string | undefined
  views: ProjectView[]
  tone: Tone
  score: number
}

function groupClients(views: ProjectView[], costs: CostsReport | null): ClientView[] {
  const groups = new Map<string, ClientView>()
  for (const v of views) {
    const awsKey = costClientFor(v.project.id, v.project.name)
    const key = awsKey ?? `project:${v.project.id}`
    const g = groups.get(key) ?? {
      key,
      awsKey,
      label: (awsKey && COST_CLIENTS[awsKey]?.label) || v.project.name,
      icon: CLIENT_ICONS[awsKey ?? v.project.id],
      views: [],
      tone: "calm" as Tone,
      score: 0,
    }
    g.views.push(v)
    g.score += v.score
    if (TONE_RANK[v.tone] > TONE_RANK[g.tone]) g.tone = v.tone
    groups.set(key, g)
  }
  // AWS spend under a Client tag that no Pulse project points to still gets a card.
  for (const m of costs?.months ?? []) {
    for (const [awsKey, amount] of Object.entries(m.clients)) {
      if (groups.has(awsKey) || amount < 0.005) continue
      groups.set(awsKey, {
        key: awsKey,
        awsKey,
        label: COST_CLIENTS[awsKey]?.label ?? awsKey,
        icon: CLIENT_ICONS[awsKey],
        views: [],
        tone: "calm",
        score: -1,
      })
    }
  }
  return [...groups.values()].sort((a, b) => b.score - a.score || a.label.localeCompare(b.label))
}

function clientMatches(c: ClientView, f: (typeof FILTERS)[number]): boolean {
  if (f.id === "all") return true
  if (c.views.length === 0) return false
  return f.id === "quiet" ? c.views.every(f.test) : c.views.some(f.test)
}

function money(amount: number, currency: string): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: currency || "USD", minimumFractionDigits: 2 }).format(
    Math.abs(amount) < 0.005 ? 0 : amount,
  )
}

function monthName(start: string, long = false): string {
  return new Date(`${start}T00:00:00Z`).toLocaleDateString("en-US", { month: long ? "long" : "short", timeZone: "UTC" })
}

function shortDate(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
}

/** [last month, this month], either possibly missing. */
function lastAndThis(costs: CostsReport | null) {
  const months = costs?.months ?? []
  return { last: months.length > 1 ? months[months.length - 2] : undefined, current: months[months.length - 1] }
}

function AwsSummary({ costs, busy, now, onRefresh }: { costs: CostsReport | null; busy: boolean; now: number; onRefresh: () => void }) {
  const { last, current } = lastAndThis(costs)
  const canRefresh = !busy && costs?.configured && (!costs.refreshAfter || now >= costs.refreshAfter)

  return (
    <section aria-labelledby="aws-costs" className="rounded-[var(--radius-lg)] border border-line bg-surface p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="aws-costs" className="text-xl">
          AWS costs
        </h2>
        {costs?.configured && (
          <div className="flex items-center gap-3 text-sm text-ink-muted">
            {costs.fetchedAt && <span>Updated {ago(new Date(costs.fetchedAt).toISOString(), now)}</span>}
            <button
              type="button"
              className="btn btn-ghost"
              disabled={!canRefresh}
              title={canRefresh ? "Ask Cost Explorer again ($0.01)" : "Cost Explorer can be asked again an hour after the last check"}
              onClick={onRefresh}
            >
              {busy ? "Checking…" : "Refresh"}
            </button>
          </div>
        )}
      </div>

      {!costs ? (
        <p className="mt-3 text-sm text-ink-muted">Loading…</p>
      ) : !costs.configured ? (
        <p className="mt-3 text-sm text-ink-muted">
          Not connected. Set the AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY Worker secrets, for an IAM identity allowed only
          ce:GetCostAndUsage, to see each client&rsquo;s AWS cost here.
        </p>
      ) : (
        <>
          {costs.error && (
            <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">
              {costs.error}
            </p>
          )}
          {current && (
            <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Figure label={`${monthName(current.start, true)} so far`} value={money(current.total, costs.currency)} strong />
              <Figure label={last ? `All of ${monthName(last.start, true)}` : "Last month"} value={last ? money(last.total, costs.currency) : "—"} />
              <Figure label={`Untagged, ${monthName(current.start)}`} value={money(current.untagged, costs.currency)} />
              <Figure label={last ? `Untagged, ${monthName(last.start)}` : "Untagged, last month"} value={last ? money(last.untagged, costs.currency) : "—"} />
            </dl>
          )}
          <p className="mt-4 text-xs text-ink-muted">
            The whole account, from Cost Explorer. A client&rsquo;s cost only counts from the day its resources got their Client tag
            (each card says when); anything before that, and anything never tagged, is under Untagged. Cost Explorer runs about a day
            behind. Numbers are kept for 6 hours; each refresh is a $0.01 Cost Explorer call.
          </p>
        </>
      )}
    </section>
  )
}

function Figure({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className={`mt-0.5 tabular-nums ${strong ? "text-2xl font-semibold" : "text-lg"}`}>{value}</dd>
    </div>
  )
}

function ClientCost({ awsKey, costs }: { awsKey: string | null; costs: CostsReport | null }) {
  if (!awsKey) return <p className="shrink-0 whitespace-nowrap text-sm text-ink-muted">Not on AWS</p>
  if (!costs?.configured || !costs.months.length) return <p className="shrink-0 whitespace-nowrap text-sm text-ink-muted">AWS: —</p>
  const { last, current } = lastAndThis(costs)
  const since = COST_CLIENTS[awsKey]?.taggedSince
  const countedFrom = since && last && since > last.start ? since : null
  return (
    <div className="shrink-0 text-right">
      <p className="text-xs text-ink-muted">AWS, {current ? `${monthName(current.start)} so far` : "this month"}</p>
      <p className="text-xl font-semibold tabular-nums">{money(current?.clients[awsKey] ?? 0, costs.currency)}</p>
      <p className="text-xs text-ink-muted tabular-nums">
        {last ? `${monthName(last.start)}: ${money(last.clients[awsKey] ?? 0, costs.currency)}` : ""}
        {countedFrom && ` · counted from ${shortDate(countedFrom)}`}
      </p>
    </div>
  )
}

type Todo =
  | { kind: "ask"; id: string; view: ProjectView; ask: PulseAsk }
  | { kind: "blocker"; id: string; view: ProjectView; blocker: PulseBlocker; due: boolean }
  | { kind: "work"; id: string; view: ProjectView; work: PulseWork }
  | { kind: "task"; id: string; view: ProjectView; task: PulseTask }

function todosFor(c: ClientView): Todo[] {
  const out: Todo[] = []
  for (const v of c.views) for (const a of v.asks) out.push({ kind: "ask", id: a.id, view: v, ask: a })
  const blockers = c.views.flatMap((v) => v.blockers.map((b) => ({ v, b, due: v.due.includes(b) })))
  blockers.sort((x, y) => Number(y.due) - Number(x.due))
  for (const { v, b, due } of blockers) out.push({ kind: "blocker", id: b.id, view: v, blocker: b, due })
  for (const v of c.views) for (const w of v.work) out.push({ kind: "work", id: w.id, view: v, work: w })
  for (const v of c.views) for (const t of v.tasks) out.push({ kind: "task", id: `${t.id}:${v.project.id}`, view: v, task: t })
  return out
}

const TODO_SHOWN = 6

function ClientCard({
  client: c,
  data,
  costs,
  gaps,
  now,
  open,
  onToggle,
  onAct,
}: {
  client: ClientView
  data: PulseData
  costs: CostsReport | null
  gaps: ProjectGaps[]
  now: number
  open: string | null
  onToggle: (projectId: string) => void
  onAct: (action: string, args: Record<string, unknown>) => Promise<boolean>
}) {
  const [all, setAll] = useState(false)
  const todos = todosFor(c)
  const shownTodos = all ? todos : todos.slice(0, TODO_SHOWN)
  const many = c.views.length > 1
  const lastAt = c.views.reduce((m, v) => (v.lastAt > m ? v.lastAt : m), "")
  const note = c.awsKey ? COST_CLIENT_NOTES[c.awsKey] : undefined

  return (
    <article className={`overflow-hidden rounded-[var(--radius-lg)] border border-l-4 border-line bg-surface ${TONE_BORDER[c.tone]}`}>
      <header className="flex items-start gap-4 p-5">
        <ClientAvatar label={c.label} icon={c.icon} />
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-medium">{c.label}</h3>
          <p className="mt-0.5 text-sm text-ink-muted">
            {c.views.length ? plural(c.views.length, "project") : "No Pulse project"}
            {lastAt && ` · updated ${ago(lastAt, now)}`}
          </p>
          {note && costs?.configured && <p className="mt-1 text-xs text-ink-faint">{note}</p>}
        </div>
        <ClientCost awsKey={c.awsKey} costs={costs} />
      </header>

      {gaps.some((g) => g.open > 0) && (
        <p className="border-t border-line px-5 py-3 text-sm text-ink-muted">
          Feature gaps:{" "}
          {gaps
            .filter((g) => g.open > 0)
            .map((g, i) => (
              <span key={g.id}>
                {i > 0 && " · "}
                <a href={`#gaps/${g.id}`} className="text-accent underline-offset-4 hover:underline">
                  {gaps.length > 1 ? `${g.name} ${g.open}` : `${g.open} to add`}
                </a>
                {g.importantOpen > 0 && <span className="text-red-600 dark:text-red-400"> ({g.importantOpen} important)</span>}
              </span>
            ))}
        </p>
      )}

      {c.views.length > 0 && (
        <div className="border-t border-line px-5 py-4">
          <h4 className="eyebrow">To do{todos.length ? ` · ${todos.length}` : ""}</h4>
          {todos.length === 0 ? (
            <p className="mt-2 text-sm text-ink-muted">Nothing open.</p>
          ) : (
            <ul className="mt-2 space-y-2.5 text-sm">
              {shownTodos.map((t) => (
                <TodoItem key={t.id} todo={t} showProject={many} now={now} onAct={onAct} />
              ))}
            </ul>
          )}
          {todos.length > TODO_SHOWN && (
            <button type="button" className="mt-3 text-sm text-accent underline underline-offset-4" onClick={() => setAll(!all)}>
              {all ? "Show fewer" : `Show all ${todos.length}`}
            </button>
          )}
        </div>
      )}

      {c.views.length > 0 && (
        <div className="divide-y divide-line border-t border-line">
          {c.views.map((v) => (
            <ProjectRow key={v.project.id} view={v} data={data} now={now} expanded={open === v.project.id} onToggle={() => onToggle(v.project.id)} />
          ))}
        </div>
      )}
    </article>
  )
}

/** The client's own icon, or its initials in a circle when there isn't one. */
function ClientAvatar({ label, icon }: { label: string; icon: string | undefined }) {
  if (icon) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- static export: tiny local icons, no image optimizer
      <img src={withBasePath(icon)} alt="" width={40} height={40} className="size-10 shrink-0 rounded-[10px] object-contain" />
    )
  }
  return (
    <span
      aria-hidden="true"
      className="flex size-10 shrink-0 items-center justify-center rounded-full border border-line bg-surface-2 text-sm font-semibold text-ink-muted"
    >
      {initials(label)}
    </span>
  )
}

function TodoItem({
  todo: t,
  showProject,
  now,
  onAct,
}: {
  todo: Todo
  showProject: boolean
  now: number
  onAct: (action: string, args: Record<string, unknown>) => Promise<boolean>
}) {
  const [busy, setBusy] = useState(false)
  const where = showProject ? t.view.project.name : ""
  const meta = (parts: Array<string | false | undefined>) => parts.filter(Boolean).join(" · ")

  if (t.kind === "ask") {
    return (
      <li className="flex items-start gap-3">
        <button
          type="button"
          role="checkbox"
          aria-checked={false}
          aria-label={`Mark done: ${t.ask.text}`}
          title="I did this"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            if (!(await onAct("ask-done", { id: t.ask.id }))) setBusy(false)
          }}
          className="mt-0.5 size-4 shrink-0 rounded-[4px] border-2 border-accent hover:bg-accent/15 disabled:opacity-50"
        />
        <span className="min-w-0">
          <span className="mr-1.5 text-xs font-semibold uppercase tracking-wide text-accent">You</span>
          {t.ask.text}
          <span className="block text-xs text-ink-muted">{meta([where, `asked by ${t.ask.agent} ${ago(t.ask.createdAt, now)}`])}</span>
        </span>
      </li>
    )
  }

  if (t.kind === "blocker") {
    const days = daysWaiting(t.blocker, now)
    return (
      <li className="flex items-start gap-3">
        <Dot className="bg-amber-500" />
        <span className="min-w-0">
          <span className="mr-1.5 text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">
            Waiting on {contactName(t.view.project, t.blocker)}
          </span>
          {t.blocker.need}
          <span className="block text-xs text-ink-muted">
            {meta([where, plural(days, "day")])}
            {t.due && <span className="text-amber-700 dark:text-amber-400"> · time to follow up</span>}
          </span>
        </span>
      </li>
    )
  }

  if (t.kind === "work") {
    const w = t.work
    const live = w.status === "active" && now - Date.parse(w.updatedAt) < LIVE_MS
    const label = live ? "Working now" : w.status === "paused" ? "Paused" : w.status === "waiting" ? "Waiting" : "In progress"
    return (
      <li className="flex items-start gap-3">
        <Dot className={live ? "bg-positive" : "bg-line"} />
        <span className="min-w-0">
          <span className={`mr-1.5 text-xs font-semibold uppercase tracking-wide ${live ? "text-positive" : "text-ink-muted"}`}>{label}</span>
          {w.title}
          <span className="block text-xs text-ink-muted">
            {meta([where, w.nextStep ? `next: ${w.nextStep}` : w.leftOff ? `left off: ${w.leftOff}` : w.latest, `${w.agent}, ${ago(w.updatedAt, now)}`])}
          </span>
        </span>
      </li>
    )
  }

  return (
    <li className="flex items-start gap-3">
      <Dot className="border border-ink-faint" />
      <span className="min-w-0">
        <span className="mr-1.5 text-xs font-semibold uppercase tracking-wide text-ink-muted">Task</span>
        {t.task.title}
        {where && <span className="block text-xs text-ink-muted">{where}</span>}
      </span>
    </li>
  )
}

function Dot({ className }: { className: string }) {
  return <span aria-hidden="true" className={`mt-1.5 size-2 shrink-0 rounded-full ${className}`} />
}

function Detail({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="eyebrow">{title}</h3>
      <ul className="mt-2 space-y-3">{children}</ul>
    </div>
  )
}

function TasksSection({
  data,
  tasks,
  onAct,
}: {
  data: PulseData
  tasks: PulseTask[]
  onAct: (action: string, args: Record<string, unknown>) => Promise<boolean>
}) {
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState("")
  const [details, setDetails] = useState("")
  const [kind, setKind] = useState<PulseTask["kind"]>("all")
  const [includeNew, setIncludeNew] = useState(true)

  async function add(event: React.FormEvent) {
    event.preventDefault()
    if (await onAct("task-add", { title, details, kind, includeNew })) {
      setTitle("")
      setDetails("")
      setAdding(false)
    }
  }

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl">Tasks for all projects</h2>
          <p className="mt-1 text-sm text-ink-muted">Agents pick these up the next time they work on each project.</p>
        </div>
        {!adding && (
          <button type="button" className="btn btn-ghost" onClick={() => setAdding(true)}>
            New task
          </button>
        )}
      </div>

      {adding && (
        <form onSubmit={add} className="mt-4 space-y-3 rounded-[var(--radius-lg)] border border-line bg-surface p-4">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What every project needs, e.g. a 'Built by Megulo' footer"
            aria-label="Task"
            maxLength={200}
            required
            className="w-full rounded-[var(--radius-md)] border border-line bg-bg px-3 py-2 text-sm focus:border-accent focus:outline-none"
          />
          <input
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Details (optional)"
            aria-label="Details"
            maxLength={1000}
            className="w-full rounded-[var(--radius-md)] border border-line bg-bg px-3 py-2 text-sm focus:border-accent focus:outline-none"
          />
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as PulseTask["kind"])}
              aria-label="Which projects"
              className="rounded-[var(--radius-md)] border border-line bg-bg px-3 py-2"
            >
              <option value="all">Websites and apps</option>
              <option value="website">Websites only</option>
              <option value="mobile_app">Mobile apps only</option>
            </select>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={includeNew} onChange={(e) => setIncludeNew(e.target.checked)} />
              Also for projects added later
            </label>
          </div>
          <div className="flex gap-3">
            <button type="submit" className="btn btn-primary" disabled={!title.trim()}>
              Add task
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setAdding(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {tasks.length === 0 && !adding && <p className="mt-4 text-sm text-ink-muted">No tasks for all projects.</p>}
      <ul className="mt-4 space-y-3">
        {tasks.map((t) => {
          const applies = data.projects.filter((p) => taskApplies(t, p))
          const handled = applies.filter((p) => t.results[p.id])
          const left = applies.filter((p) => !t.results[p.id])
          const pct = applies.length ? Math.round((handled.length / applies.length) * 100) : 0
          return (
            <li key={t.id} className="rounded-[var(--radius-lg)] border border-line bg-surface p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <p className="font-medium">{t.title}</p>
                <span className="text-sm text-ink-muted">
                  {handled.length} of {applies.length} projects
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                <div className="h-full rounded-full bg-positive" style={{ width: `${pct}%` }} />
              </div>
              {t.details && <p className="mt-2 text-sm text-ink-muted">{t.details}</p>}
              {left.length > 0 && <p className="mt-2 text-sm">Still to do: {left.map((p) => p.name).join(", ")}</p>}
              {handled.map((p) => {
                const r = t.results[p.id]
                return r ? (
                  <p key={p.id} className="mt-1 text-sm text-ink-muted">
                    {p.name}: {r.state === "done" ? "done" : "skipped"} by {r.agent}
                    {r.note ? `, ${r.note}` : ""}
                  </p>
                ) : null
              })}
              <button
                type="button"
                className="mt-3 text-sm text-ink-muted underline underline-offset-4 hover:text-ink"
                onClick={() => window.confirm(`Archive "${t.title}"? Agents stop picking it up.`) && onAct("task-archive", { id: t.id })}
              >
                Archive task
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function EmptyBoard({ onUploaded }: { onUploaded: () => Promise<void> }) {
  return (
    <div className="mt-6 rounded-[var(--radius-lg)] border border-dashed border-line p-6 text-sm text-ink-muted">
      <p className="font-medium text-ink">No projects yet.</p>
      <p className="mt-2">
        Bring your projects over by uploading your local Pulse file. On your Mac it&rsquo;s{" "}
        <code className="font-mono">~/Projects/pulse/data/pulse.json</code>. In the file picker, press{" "}
        <kbd className="font-mono">Cmd+Shift+G</kbd> and paste that path to jump to it.
      </p>
      <div className="mt-4">
        <UploadBoard hasProjects={false} onUploaded={onUploaded} />
      </div>
    </div>
  )
}

/**
 * Loads a whole board from a pulse.json file picked in the browser. The file is
 * checked here for anything that looks like a key or password, which can be
 * left behind; the worker checks again, and keeps the board it replaces as a
 * backup.
 */
function UploadBoard({ hasProjects, onUploaded }: { hasProjects: boolean; onUploaded: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null)
  const [held, setHeld] = useState<{ name: string; data: PulseBoardFile; hits: SecretHit[] } | null>(null)

  async function pick(file: File) {
    setMessage(null)
    setHeld(null)
    if (file.size > 5 * 1024 * 1024) {
      setMessage({ tone: "error", text: "That file is over 5 MB, which is too big for a Pulse board." })
      return
    }
    let data: unknown
    try {
      data = JSON.parse(await file.text())
    } catch {
      setMessage({ tone: "error", text: `${file.name} isn't a JSON file. Pick pulse.json from your Pulse folder.` })
      return
    }
    if (!data || typeof data !== "object" || !Array.isArray((data as { projects?: unknown }).projects)) {
      setMessage({ tone: "error", text: `${file.name} doesn't look like a Pulse board. Pick pulse.json from your Pulse folder.` })
      return
    }
    const board = data as PulseBoardFile
    // Checked here first, so a key in the file never leaves this computer.
    const hits = findSecrets(board)
    if (hits.length) {
      setHeld({ name: file.name, data: board, hits })
      return
    }
    await send(file.name, board)
  }

  async function send(name: string, data: PulseBoardFile) {
    if (
      hasProjects &&
      !window.confirm(`Replace the whole board with the ${data.projects.length} projects in ${name}? The current board is kept as a backup.`)
    ) {
      return
    }
    setHeld(null)
    setBusy(true)
    try {
      const res = await api<{ projects: number; warnings: number }>("/pulse/import", {
        method: "POST",
        body: { data, replace: hasProjects },
      })
      await onUploaded()
      const fixed = res.warnings ? ` ${res.warnings} entries needed tidying and were fixed on the way in.` : ""
      setMessage({ tone: "ok", text: `Brought over ${res.projects} ${res.projects === 1 ? "project" : "projects"}.${fixed}` })
    } catch (e) {
      const text = e instanceof Error ? e.message : "That upload didn't go through."
      setMessage({
        tone: "error",
        text: text.includes("--replace") ? "The board already has projects. Reload the page and use Replace the board from a file." : text,
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <label className={`btn ${hasProjects ? "btn-ghost" : "btn-primary"} inline-flex cursor-pointer ${busy ? "pointer-events-none opacity-60" : ""}`}>
        {busy ? "Uploading…" : hasProjects ? "Choose a file to replace the board" : "Upload pulse.json"}
        <input
          type="file"
          accept=".json,application/json"
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ""
            if (file) void pick(file)
          }}
        />
      </label>

      {held && (
        <div role="alert" className="mt-4 rounded-[var(--radius-md)] border border-line bg-surface-2 p-4 text-sm text-ink">
          <p className="font-medium">
            {held.name} has {held.hits.length} {held.hits.length === 1 ? "spot" : "spots"} that look like a password or key, so
            nothing was uploaded.
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-muted">
            {held.hits.slice(0, 8).map((h, i) => (
              <li key={i}>
                {h.where}: {h.kind}
              </li>
            ))}
            {held.hits.length > 8 && <li>and {held.hits.length - 8} more</li>}
          </ul>
          <p className="mt-3 text-ink-muted">
            You can upload everything else, with just those parts swapped for &ldquo;[removed]&rdquo;. Your file on the Mac stays
            as it is.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" onClick={() => void send(held.name, stripBoard(held.data))}>
              Upload without those parts
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setHeld(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {message && (
        <p
          role={message.tone === "error" ? "alert" : "status"}
          className={`mt-3 text-sm ${message.tone === "error" ? "text-red-600 dark:text-red-400" : "text-positive"}`}
        >
          {message.text}
        </p>
      )}
    </div>
  )
}

type PulseBoardFile = { projects: unknown[] } & Record<string, unknown>

function TerminalSetup() {
  return (
    <details className="rounded-[var(--radius-lg)] border border-line bg-surface p-4 text-sm">
      <summary className="cursor-pointer font-medium">Terminal setup</summary>
      <div className="mt-3 space-y-2 text-ink-muted">
        <p>
          Agents update this board with the same <code className="font-mono">pulse</code> command as before. It now sends each
          change here, signed with a Cloudflare Access service token that stays on your Mac. Keys and passwords are refused:
          the board only notes that access was given.
        </p>
        <p>
          The full steps are in <code className="font-mono">tools/pulse/README.md</code> in the site&rsquo;s repo.
        </p>
      </div>
    </details>
  )
}
