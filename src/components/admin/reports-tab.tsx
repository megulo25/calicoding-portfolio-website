"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { api } from "./api"

// Mirrors client-reporter/server (core.ts and server.ts). Reports come
// from the owner-only report button in client apps and sites; the Worker
// passes these calls on to the reporter API (worker/reporter.ts).
type ReportType = "bug" | "feature" | "change"
type ReportStatus = "new" | "seen" | "in-progress" | "done" | "wont-do"

interface Report {
  id: string
  clientId: string
  clientName: string
  type: ReportType
  status: ReportStatus
  description: string
  reporter?: Record<string, string>
  context?: Record<string, unknown>
  video?: { contentType: string; bytes: number; seconds?: number }
  note?: string
  createdAt: string
  submittedAt?: string
  updatedAt?: string
}

interface ListResponse {
  configured?: boolean
  reports: Report[]
  retentionDays?: number
}

interface OneResponse {
  report: Report
  videoUrl?: string
}

const TYPE_LABEL: Record<ReportType, string> = { bug: "Problem", feature: "Feature idea", change: "Change" }

const STATUSES: Array<{ id: ReportStatus; label: string }> = [
  { id: "new", label: "New" },
  { id: "seen", label: "Seen" },
  { id: "in-progress", label: "In progress" },
  { id: "done", label: "Done" },
  { id: "wont-do", label: "Won't do" },
]

const STATUS_LABEL = Object.fromEntries(STATUSES.map((s) => [s.id, s.label])) as Record<ReportStatus, string>

const STATUS_STYLE: Record<ReportStatus, string> = {
  new: "bg-accent/15 text-accent",
  seen: "bg-line text-ink-muted",
  "in-progress": "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  done: "bg-positive/15 text-positive",
  "wont-do": "bg-line text-ink-muted",
}

const SELECT = "rounded-[var(--radius-md)] border border-line bg-bg px-3 py-2 text-sm"

/** Context fields in the order they're shown. Anything else the app sends is listed after them. */
const CONTEXT_LABELS: Array<[string, string]> = [
  ["platform", "Platform"],
  ["appVersion", "App version"],
  ["build", "Build"],
  ["url", "Page"],
  ["title", "Page title"],
  ["screen", "Screen"],
  ["device", "Device"],
  ["model", "Model"],
  ["os", "OS"],
  ["osVersion", "OS version"],
  ["userAgent", "Browser"],
  ["viewport", "Viewport"],
  ["language", "Language"],
  ["locale", "Locale"],
  ["timezone", "Time zone"],
  ["online", "Online"],
]
// "ip" is the device's address as Cloudflare saw it. Kept out of the details list on purpose.
const CONTEXT_HIDDEN = new Set(["errors", "ip"])

/**
 * The report to open from the URL. Report emails link to /admin/?report=<id>;
 * #reports?report=<id> works too (the hash form doesn't survive the Access sign-in page).
 */
export function reportIdFromLocation(): string | null {
  if (typeof window === "undefined") return null
  const fromQuery = new URLSearchParams(window.location.search).get("report")
  const hashQuery = window.location.hash.split("?")[1] ?? ""
  const id = fromQuery ?? new URLSearchParams(hashQuery).get("report")
  return id && /^[A-Za-z0-9_-]{1,64}$/.test(id) ? id : null
}

function showInUrl(id: string | null) {
  const search = id ? `?report=${encodeURIComponent(id)}` : ""
  window.history.replaceState(null, "", `${window.location.pathname}${search}#reports`)
}

function formatWhen(iso: string | undefined): string {
  if (!iso) return "—"
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })
}

function formatSeconds(seconds: number | undefined): string {
  if (seconds === undefined || !Number.isFinite(seconds)) return ""
  const s = Math.round(seconds)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
}

function whoSent(report: Report): string {
  const r = report.reporter ?? {}
  return r.name || r.email || r.accountId || r.id || "Owner (no sign-in)"
}

function firstLine(text: string): string {
  return text.split("\n")[0]?.trim() || "(No description, see the recording.)"
}

function contextValue(value: unknown): string {
  if (typeof value === "boolean") return value ? "Yes" : "No"
  if (typeof value === "string" || typeof value === "number") return String(value)
  if (value === null || value === undefined) return ""
  return JSON.stringify(value)
}

export function ReportsTab({ configured, onNewCount }: { configured: boolean; onNewCount?: (count: number) => void }) {
  const [reports, setReports] = useState<Report[] | null>(null)
  const [retentionDays, setRetentionDays] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [client, setClient] = useState("")
  const [status, setStatus] = useState<"" | ReportStatus>("")
  const [selectedId, setSelectedId] = useState<string | null>(() => reportIdFromLocation())
  // The open report right now, for async work that finishes after the user has moved on.
  const selectedRef = useRef(selectedId)
  useEffect(() => {
    selectedRef.current = selectedId
  }, [selectedId])
  const [reload, setReload] = useState(0)

  useEffect(() => {
    if (!configured) return
    let alive = true
    // One call for everything; filtering here keeps the client list complete.
    api<ListResponse>("/reports").then(
      (data) => {
        if (!alive) return
        setReports(data.reports)
        setRetentionDays(data.retentionDays ?? null)
        setError(null)
      },
      (err: unknown) => alive && setError(err instanceof Error ? err.message : "Couldn't load reports."),
    )
    return () => {
      alive = false
    }
  }, [configured, reload])

  useEffect(() => {
    if (reports) onNewCount?.(reports.filter((r) => r.status === "new").length)
  }, [reports, onNewCount])

  const clients = useMemo(() => {
    const byId = new Map<string, string>()
    for (const r of reports ?? []) byId.set(r.clientId, r.clientName || r.clientId)
    return [...byId].sort((a, b) => a[1].localeCompare(b[1]))
  }, [reports])

  const shown = useMemo(
    () =>
      (reports ?? [])
        .filter((r) => (!client || r.clientId === client) && (!status || r.status === status))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [reports, client, status],
  )

  function select(id: string | null) {
    const previous = selectedId
    setSelectedId(id)
    showInUrl(id)
    // Below the lg width the list and the report share one column: start the report (or the list) at the top,
    // and move keyboard focus to the report when it opens and back to its list item when it closes.
    if (typeof window !== "undefined" && !window.matchMedia("(min-width: 1024px)").matches) {
      window.scrollTo({ top: 0 })
      requestAnimationFrame(() => {
        const target = id
          ? document.getElementById("report-detail")
          : previous
            ? document.querySelector<HTMLElement>(`[data-report-id="${CSS.escape(previous)}"]`)
            : null
        // A report that's no longer listed (just deleted, or filtered out) sends focus to the heading.
        ;(target ?? document.getElementById("reports-heading"))?.focus({ preventScroll: true })
      })
    }
  }

  function replace(updated: Report) {
    setReports((list) => list?.map((r) => (r.id === updated.id ? updated : r)) ?? list)
  }

  function removed(id: string) {
    setReports((list) => list?.filter((r) => r.id !== id) ?? list)
    // A slow delete may finish after another report was opened: leave that one open.
    if (selectedRef.current !== id) return // a slow delete finished after another report was opened: leave that one open
    setSelectedId(null)
    showInUrl(null)
    // The deleted report's list item is gone, so focus goes to the heading (on every screen size).
    requestAnimationFrame(() => document.getElementById("reports-heading")?.focus({ preventScroll: true }))
  }

  if (!configured) {
    return (
      <div className="max-w-2xl">
        <h2 className="text-xl">Reports</h2>
        <p className="mt-3 rounded-[var(--radius-md)] border border-line bg-surface px-4 py-3 text-sm text-ink-muted">
          Reports aren&apos;t switched on yet. Set the REPORTER_API_URL variable (the reporter server&apos;s tunnel address) and
          the REPORTER_ADMIN_KEY and REPORTER_PROXY_SECRET secrets on the Worker, then reload this page. Until then the report
          button in client apps can&apos;t send anything.
        </p>
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
      {/* Phones and tablets show the list or the open report, not both. */}
      <div className={`min-w-0 lg:col-span-5 ${selectedId ? "hidden lg:block" : ""}`}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="reports-heading" tabIndex={-1} className="text-xl outline-none">
            Reports
          </h2>
          <button type="button" className="text-sm text-ink-muted underline underline-offset-4 hover:text-ink" onClick={() => setReload((n) => n + 1)}>
            Refresh
          </button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <select value={client} onChange={(e) => setClient(e.target.value)} aria-label="Client" className={SELECT}>
            <option value="">All clients</option>
            {clients.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value as "" | ReportStatus)} aria-label="Status" className={SELECT}>
            <option value="">Any status</option>
            {STATUSES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        {error && (
          <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
        {reports === null && !error && <p className="mt-4 text-sm text-ink-muted">Loading…</p>}
        {reports?.length === 0 && (
          <p className="mt-4 text-sm text-ink-muted">
            No reports yet. When a client&apos;s owner taps the report button in their app or site, it shows up here and you get an email.
          </p>
        )}
        {reports && reports.length > 0 && shown.length === 0 && (
          <p className="mt-4 text-sm text-ink-muted">No reports match these filters.</p>
        )}
        {shown.length > 0 && (
          <ul className="mt-4 space-y-2">
            {shown.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => select(r.id)}
                  data-report-id={r.id}
                  aria-current={selectedId === r.id ? "true" : undefined}
                  className={`w-full rounded-[var(--radius-lg)] border bg-surface px-4 py-3 text-left transition-colors ${
                    selectedId === r.id ? "border-ink" : "border-line hover:border-ink-faint"
                  }`}
                >
                  <span className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">{r.clientName || r.clientId}</span>
                    <span className="text-ink-muted">· {TYPE_LABEL[r.type] ?? r.type}</span>
                    <span className={`ml-auto rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLE[r.status] ?? ""}`}>
                      {STATUS_LABEL[r.status] ?? r.status}
                    </span>
                  </span>
                  <span className="mt-1 block truncate text-sm">{firstLine(r.description)}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                    <span>{whoSent(r)}</span>
                    <span>{formatWhen(r.submittedAt ?? r.createdAt)}</span>
                    {r.video && (
                      <span className="rounded-full border border-line px-2 py-0.5">
                        Recording{r.video.seconds !== undefined ? ` ${formatSeconds(r.video.seconds)}` : ""}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {retentionDays !== null && reports && reports.length > 0 && (
          <p className="mt-4 text-xs text-ink-faint">Reports and their recordings are deleted automatically after {retentionDays} days.</p>
        )}
      </div>

      <div
        id="report-detail"
        tabIndex={-1}
        aria-label="Report"
        className={`min-w-0 outline-none lg:col-span-7 ${selectedId ? "" : "hidden lg:block"}`}
      >
        {selectedId ? (
          <ReportDetail key={selectedId} id={selectedId} onChange={replace} onDeleted={removed} onClose={() => select(null)} />
        ) : (
          reports &&
          reports.length > 0 && <p className="text-sm text-ink-muted">Pick a report to see the details and the recording.</p>
        )}
      </div>
    </div>
  )
}

function ReportDetail({
  id,
  onChange,
  onDeleted,
  onClose,
}: {
  id: string
  onChange: (report: Report) => void
  onDeleted: (id: string) => void
  onClose: () => void
}) {
  const [data, setData] = useState<OneResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState<string | null>(null)
  const [videoFailed, setVideoFailed] = useState(false)
  const [reload, setReload] = useState(0)
  // The note as last loaded, so a reload doesn't overwrite a note being typed.
  const loadedNote = useRef<string | null>(null)

  useEffect(() => {
    let alive = true
    api<OneResponse>(`/reports/${encodeURIComponent(id)}`).then(
      (d) => {
        if (!alive) return
        setData(d)
        const saved = d.report.note ?? ""
        // Read the ref now: the updater may run on a later render, after the ref has moved on.
        const before = loadedNote.current
        setNote((current) => (before === null || current === before ? saved : current))
        loadedNote.current = saved
        setVideoFailed(false)
        setError(null)
      },
      (err: unknown) => alive && setError(err instanceof Error ? err.message : "Couldn't load that report."),
    )
    return () => {
      alive = false
    }
  }, [id, reload])

  async function save(change: { status?: ReportStatus; note?: string }, label: string) {
    setBusy(label)
    setError(null)
    try {
      const { report } = await api<{ report: Report }>(`/reports/${encodeURIComponent(id)}`, { method: "PATCH", body: change })
      setData((d) => (d ? { ...d, report } : d))
      if (change.note !== undefined) loadedNote.current = report.note ?? ""
      onChange(report)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that.")
    } finally {
      setBusy(null)
    }
  }

  async function remove() {
    if (!window.confirm("Delete this report and its recording? This can't be undone.")) return
    setBusy("delete")
    setError(null)
    try {
      await api(`/reports/${encodeURIComponent(id)}`, { method: "DELETE" })
      onDeleted(id)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't delete that.")
      setBusy(null)
    }
  }

  if (!data) {
    return error ? (
      <div>
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
        <button type="button" className="mt-3 text-sm text-ink-muted underline underline-offset-4 hover:text-ink" onClick={onClose}>
          Close
        </button>
      </div>
    ) : (
      <p className="text-sm text-ink-muted">Loading…</p>
    )
  }

  const { report, videoUrl } = data
  const context = report.context ?? {}
  const errors = Array.isArray(context.errors) ? context.errors.map((e) => String(e)) : []
  const known = new Set(CONTEXT_LABELS.map(([key]) => key))
  const rows: Array<[string, string]> = [
    ...CONTEXT_LABELS.filter(([key]) => context[key] !== undefined && context[key] !== "").map(
      ([key, label]): [string, string] => [label, contextValue(context[key])],
    ),
    ...Object.keys(context)
      .filter((key) => !known.has(key) && !CONTEXT_HIDDEN.has(key) && context[key] !== "")
      .map((key): [string, string] => [key, contextValue(context[key])]),
  ]
  const reporter = report.reporter ?? {}
  const noteDirty = note !== (report.note ?? "")

  return (
    <article className="rounded-[var(--radius-lg)] border border-line bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-ink-muted">
            {report.clientName || report.clientId} · {TYPE_LABEL[report.type] ?? report.type}
          </p>
          <h3 className="mt-1 text-lg">{firstLine(report.description)}</h3>
        </div>
        <button type="button" className="text-sm text-ink-muted underline underline-offset-4 hover:text-ink" onClick={onClose}>
          <span className="lg:hidden">Back to reports</span>
          <span className="hidden lg:inline">Close</span>
        </button>
      </div>

      <p className="mt-2 text-sm text-ink-muted">
        From {whoSent(report)}
        {reporter.email && reporter.email !== whoSent(report) ? ` (${reporter.email})` : ""}
        {reporter.role ? ` · ${reporter.role}` : ""} · {formatWhen(report.submittedAt ?? report.createdAt)}
      </p>

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Status">
        {STATUSES.map((s) => (
          <button
            key={s.id}
            type="button"
            disabled={busy !== null || report.status === s.id}
            aria-pressed={report.status === s.id}
            onClick={() => save({ status: s.id }, s.id)}
            className={`rounded-full border px-3 py-1 text-sm ${
              report.status === s.id ? "border-ink bg-ink text-bg" : "border-line hover:border-ink-faint"
            }`}
          >
            {busy === s.id ? "Saving…" : s.label}
          </button>
        ))}
      </div>

      <div className="mt-5 whitespace-pre-wrap break-words text-sm leading-relaxed [overflow-wrap:anywhere]">
        {report.description || <span className="text-ink-muted">No description, see the recording.</span>}
      </div>

      {report.video && (
        <div className="mt-5">
          {videoUrl && !videoFailed ? (
            <video
              controls
              preload="metadata"
              src={videoUrl}
              onError={() => setVideoFailed(true)}
              className="max-h-[70vh] w-full rounded-[var(--radius-md)] border border-line bg-black"
            />
          ) : (
            <p className="text-sm text-ink-muted">
              {videoUrl ? "The recording didn't load. Your server may be offline. " : "The recording isn't available. "}
              <button
                type="button"
                className="underline underline-offset-4 hover:text-ink"
                onClick={() => (videoUrl ? setVideoFailed(false) : setReload((n) => n + 1))}
              >
                Try again
              </button>
            </p>
          )}
        </div>
      )}

      {rows.length > 0 && (
        <dl className="mt-5 grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-[10rem_minmax(0,1fr)]">
          {rows.map(([label, value], i) => (
            <div key={`${i}-${label}`} className="contents">
              <dt className="text-ink-muted">{label}</dt>
              <dd className="min-w-0 break-words [overflow-wrap:anywhere]">
                {label === "Page" && /^https?:\/\//.test(value) ? (
                  <a href={value} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                    {value}
                  </a>
                ) : (
                  value
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {errors.length > 0 && (
        <div className="mt-5">
          <p className="text-sm font-medium">Recent errors</p>
          <pre className="mt-2 max-h-60 overflow-auto rounded-[var(--radius-md)] border border-line bg-bg p-3 text-xs whitespace-pre-wrap">
            {errors.join("\n\n")}
          </pre>
        </div>
      )}

      <form
        className="mt-5"
        onSubmit={(e) => {
          e.preventDefault()
          void save({ note }, "note")
        }}
      >
        <label className="block text-sm font-medium">
          Note
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={2000}
            placeholder="Only you see this."
            className="mt-1.5 min-h-24 w-full rounded-[var(--radius-md)] border border-line bg-bg px-3 py-2 text-sm font-normal focus:border-accent focus:outline-none"
          />
        </label>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <button type="submit" className="btn btn-ghost" disabled={!noteDirty || busy !== null}>
            {busy === "note" ? "Saving…" : "Save note"}
          </button>
          <button
            type="button"
            className="ml-auto text-sm text-ink-muted underline underline-offset-4 hover:text-ink"
            disabled={busy !== null}
            onClick={remove}
          >
            {busy === "delete" ? "Deleting…" : "Delete report"}
          </button>
        </div>
      </form>
    </article>
  )
}
