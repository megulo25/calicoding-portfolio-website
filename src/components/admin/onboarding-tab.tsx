"use client"

import { useEffect, useState } from "react"
import {
  KIND_LABEL,
  SECTION_LABEL,
  SECTIONS_FOR,
  STATUS_LABEL,
  summarize,
  type ChecklistItem,
  type ItemStatus,
  type OnboardingClient,
  type OnboardingSummary,
  type ProjectKind,
  type SectionId,
} from "@/data/onboarding"
import { api, formatDate } from "./api"

const STATUSES: ItemStatus[] = ["needed", "asked", "received", "na"]

const STATUS_ON: Record<ItemStatus, string> = {
  needed: "bg-ink text-bg",
  asked: "bg-accent text-accent-ink",
  received: "bg-positive text-bg",
  na: "bg-ink-faint text-bg",
}

const INPUT =
  "w-full rounded-[var(--radius-md)] border border-line bg-bg px-3 py-2 text-sm font-normal focus:border-accent focus:outline-none"

function daysAgo(seconds: number): string {
  const days = Math.floor((Date.now() / 1000 - seconds) / 86400)
  return days <= 0 ? "today" : days === 1 ? "1 day ago" : `${days} days ago`
}

function message(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : fallback
}

export function OnboardingTab() {
  const [list, setList] = useState<OnboardingSummary[] | null>(null)
  const [selected, setSelected] = useState<OnboardingClient | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    api<{ clients: OnboardingSummary[] }>("/onboarding").then(
      (d) => alive && setList(d.clients),
      (e: unknown) => alive && setError(message(e, "Couldn't load clients.")),
    )
    return () => {
      alive = false
    }
  }, [])

  /** Keeps the list card in step with a client that just changed. */
  function remember(client: OnboardingClient) {
    setSelected(client)
    const summary = summarize(client)
    setList((l) => [summary, ...(l ?? []).filter((c) => c.id !== client.id)])
  }

  async function open(id: string) {
    setError(null)
    try {
      setSelected((await api<{ client: OnboardingClient }>(`/onboarding/${id}`)).client)
    } catch (e) {
      setError(message(e, "Couldn't open that client."))
    }
  }

  const waiting = (list ?? []).reduce((n, c) => n + c.asked, 0)
  const toAsk = (list ?? []).reduce((n, c) => n + c.needed, 0)
  const done = (list ?? []).filter((c) => c.total > 0 && c.received === c.total).length

  return (
    <div>
      {list && list.length > 0 && (
        <div className="mb-8 grid grid-cols-3 gap-3">
          <Count label="Still to ask for" value={toAsk} />
          <Count label="Waiting on clients" value={waiting} accent />
          <Count label="Clients with everything in" value={done} />
        </div>
      )}

      {error && (
        <p role="alert" className="mb-4 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      <div className="grid gap-10 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <NewClient onCreated={remember} onError={setError} />

          <h2 className="mt-10 text-xl">Clients</h2>
          {list === null && !error && <p className="mt-4 text-sm text-ink-muted">Loading…</p>}
          {list?.length === 0 && <p className="mt-4 text-sm text-ink-muted">No clients yet. Add one above.</p>}
          <ul className="mt-4 space-y-3">
            {list?.map((c) => (
              <li key={c.id}>
                <ClientCard summary={c} active={selected?.id === c.id} onOpen={() => open(c.id)} />
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-8">
          {selected ? (
            <ClientDetail
              key={selected.id}
              client={selected}
              onChange={remember}
              onDeleted={(id) => {
                setSelected(null)
                setList((l) => l?.filter((c) => c.id !== id) ?? null)
              }}
              onError={setError}
            />
          ) : (
            list &&
            list.length > 0 && <p className="text-sm text-ink-muted">Pick a client to see their checklist.</p>
          )}
        </div>
      </div>
    </div>
  )
}

function Count({ label, value, accent = false }: { label: string; value: number; accent?: boolean }) {
  return (
    <div className="rounded-[var(--radius-lg)] border border-line bg-surface px-4 py-3">
      <p className={`text-2xl font-semibold ${accent && value > 0 ? "text-accent" : ""}`}>{value}</p>
      <p className="text-sm text-ink-muted">{label}</p>
    </div>
  )
}

function ClientCard({ summary: c, active, onOpen }: { summary: OnboardingSummary; active: boolean; onOpen: () => void }) {
  const pct = c.total ? Math.round((c.received / c.total) * 100) : 0
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-current={active ? "true" : undefined}
      className={`w-full rounded-[var(--radius-lg)] border bg-surface p-4 text-left transition-colors ${
        active ? "border-accent" : "border-line hover:border-ink-faint"
      }`}
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-medium">{c.name}</span>
        <span className="shrink-0 rounded-full bg-surface-2 px-2.5 py-0.5 text-xs text-ink-muted">{KIND_LABEL[c.kind]}</span>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
        <div className="h-full rounded-full bg-positive" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-2 text-sm text-ink-muted">
        {c.received} of {c.total} received
        {c.asked > 0 && c.oldestAskedAt !== null && (
          <>
            {" · "}
            <span className="text-accent">
              waiting on {c.asked}, oldest asked {daysAgo(c.oldestAskedAt)}
            </span>
          </>
        )}
      </p>
    </button>
  )
}

function NewClient({ onCreated, onError }: { onCreated: (c: OnboardingClient) => void; onError: (m: string | null) => void }) {
  const [name, setName] = useState("")
  const [contact, setContact] = useState("")
  const [kind, setKind] = useState<ProjectKind>("website")
  const [busy, setBusy] = useState(false)

  async function create(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    onError(null)
    try {
      const { client } = await api<{ client: OnboardingClient }>("/onboarding", {
        method: "POST",
        body: { name, contact, kind },
      })
      onCreated(client)
      setName("")
      setContact("")
    } catch (e) {
      onError(message(e, "Couldn't add the client."))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <h2 className="text-xl">New client</h2>
      <p className="mt-2 text-sm text-ink-muted">
        Starts a checklist of what you need from them. Clients give access by inviting your email; never store a password or key here.
      </p>
      <form onSubmit={create} className="mt-5 space-y-4">
        <label className="block text-sm font-medium">
          Client or business
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required className={`mt-1.5 ${INPUT}`} />
        </label>
        <label className="block text-sm font-medium">
          Contact
          <input
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            maxLength={200}
            placeholder="Name and best way to reach them"
            className={`mt-1.5 ${INPUT}`}
          />
        </label>
        <fieldset>
          <legend className="text-sm font-medium">What you&rsquo;re building</legend>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {(Object.keys(KIND_LABEL) as ProjectKind[]).map((k) => (
              <label
                key={k}
                className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm ${
                  kind === k ? "border-ink bg-ink text-bg" : "border-line text-ink-muted hover:text-ink"
                }`}
              >
                <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
                {KIND_LABEL[k]}
              </label>
            ))}
          </div>
        </fieldset>
        <button type="submit" className="btn btn-primary" disabled={busy || !name.trim()}>
          {busy ? "Adding…" : "Add client"}
        </button>
      </form>
    </>
  )
}

function ClientDetail({
  client,
  onChange,
  onDeleted,
  onError,
}: {
  client: OnboardingClient
  onChange: (c: OnboardingClient) => void
  onDeleted: (id: string) => void
  onError: (m: string | null) => void
}) {
  const [contact, setContact] = useState(client.contact)
  const [notes, setNotes] = useState(client.notes)
  const [copied, setCopied] = useState(false)

  async function call(path: string, method: string, body?: unknown) {
    onError(null)
    try {
      const init = body === undefined ? { method } : { method, body }
      const { client: updated } = await api<{ client: OnboardingClient }>(`/onboarding/${client.id}${path}`, init)
      onChange(updated)
      return true
    } catch (e) {
      onError(message(e, "Couldn't save that change."))
      return false
    }
  }

  async function saveDetails() {
    if (contact === client.contact && notes === client.notes) return
    await call("", "PATCH", { contact, notes })
  }

  async function remove() {
    if (!window.confirm(`Delete ${client.name} and their whole checklist? This can't be undone.`)) return
    onError(null)
    try {
      await api(`/onboarding/${client.id}`, { method: "DELETE" })
      onDeleted(client.id)
    } catch (e) {
      onError(message(e, "Couldn't delete the client."))
    }
  }

  async function copyOutstanding() {
    const lines = SECTIONS_FOR[client.kind].flatMap((section) => {
      const open = client.items.filter((i) => i.section === section && (i.status === "needed" || i.status === "asked"))
      return open.length ? [`${SECTION_LABEL[section]}:`, ...open.map((i) => `- ${i.label}`), ""] : []
    })
    await navigator.clipboard.writeText(lines.join("\n").trim())
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const sections = [...new Set<SectionId>([...SECTIONS_FOR[client.kind], ...client.items.map((i) => i.section)])]

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-2xl">{client.name}</h2>
        <p className="text-sm text-ink-muted">
          {KIND_LABEL[client.kind]} · started {formatDate(client.createdAt)}
        </p>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          Contact
          <input
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            onBlur={saveDetails}
            maxLength={200}
            className={`mt-1.5 ${INPUT}`}
          />
        </label>
        <label className="block text-sm font-medium">
          Notes
          <input value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={saveDetails} maxLength={2000} className={`mt-1.5 ${INPUT}`} />
        </label>
      </div>

      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" className="btn btn-ghost" onClick={copyOutstanding}>
          {copied ? "Copied" : "Copy what's still needed"}
        </button>
        <button type="button" className="text-sm text-ink-muted underline underline-offset-4 hover:text-ink" onClick={remove}>
          Delete client
        </button>
      </div>

      {sections.map((section) => (
        <Section
          key={section}
          section={section}
          items={client.items.filter((i) => i.section === section)}
          onStatus={(item, status) => call(`/items/${item.id}`, "PATCH", { status })}
          onNote={(item, note) => call(`/items/${item.id}`, "PATCH", { note })}
          onRemove={(item) => call(`/items/${item.id}`, "DELETE")}
          onAdd={(label) => call("/items", "POST", { section, label })}
        />
      ))}
    </div>
  )
}

function Section({
  section,
  items,
  onStatus,
  onNote,
  onRemove,
  onAdd,
}: {
  section: SectionId
  items: ChecklistItem[]
  onStatus: (item: ChecklistItem, status: ItemStatus) => Promise<boolean>
  onNote: (item: ChecklistItem, note: string) => Promise<boolean>
  onRemove: (item: ChecklistItem) => Promise<boolean>
  onAdd: (label: string) => Promise<boolean>
}) {
  const [label, setLabel] = useState("")
  const received = items.filter((i) => i.status === "received").length
  const counted = items.filter((i) => i.status !== "na").length

  async function add(event: React.FormEvent) {
    event.preventDefault()
    if (label.trim() && (await onAdd(label))) setLabel("")
  }

  return (
    <section className="mt-10">
      <div className="flex items-baseline justify-between gap-3 border-b border-line pb-2">
        <h3 className="text-lg">{SECTION_LABEL[section]}</h3>
        <span className="text-sm text-ink-muted">
          {received} of {counted} received
        </span>
      </div>
      <ul>
        {items.map((item) => (
          <Item key={item.id} item={item} onStatus={onStatus} onNote={onNote} onRemove={onRemove} />
        ))}
      </ul>
      <form onSubmit={add} className="mt-3 flex gap-2">
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          maxLength={300}
          placeholder="Add something else you need"
          className={INPUT}
        />
        <button type="submit" className="btn btn-ghost shrink-0" disabled={!label.trim()}>
          Add
        </button>
      </form>
    </section>
  )
}

function Item({
  item,
  onStatus,
  onNote,
  onRemove,
}: {
  item: ChecklistItem
  onStatus: (item: ChecklistItem, status: ItemStatus) => Promise<boolean>
  onNote: (item: ChecklistItem, note: string) => Promise<boolean>
  onRemove: (item: ChecklistItem) => Promise<boolean>
}) {
  const [note, setNote] = useState(item.note)
  const [busy, setBusy] = useState(false)

  async function setStatus(status: ItemStatus) {
    if (status === item.status || busy) return
    setBusy(true)
    await onStatus(item, status)
    setBusy(false)
  }

  return (
    <li className="border-b border-line py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className={`min-w-0 flex-1 text-sm ${item.status === "na" ? "text-ink-faint line-through" : ""}`}>{item.label}</p>
        <div role="group" aria-label={`Status of ${item.label}`} className="flex shrink-0 overflow-hidden rounded-full border border-line text-xs">
          {STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={item.status === s}
              disabled={busy}
              onClick={() => setStatus(s)}
              className={`px-2.5 py-1 ${item.status === s ? STATUS_ON[s] : "text-ink-muted hover:text-ink"}`}
            >
              {STATUS_LABEL[s]}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-2 flex items-center gap-3">
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => note !== item.note && onNote(item, note)}
          maxLength={500}
          placeholder="Note"
          aria-label={`Note for ${item.label}`}
          className="min-w-0 flex-1 border-0 border-b border-transparent bg-transparent px-0 py-0.5 text-xs text-ink-muted focus:border-line focus:outline-none"
        />
        <span className="shrink-0 text-xs text-ink-faint">
          {item.status === "received" && item.receivedAt !== null
            ? `received ${formatDate(item.receivedAt)}`
            : item.status === "asked" && item.askedAt !== null
              ? `asked ${daysAgo(item.askedAt)}`
              : ""}
        </span>
        <button
          type="button"
          onClick={() => window.confirm(`Remove "${item.label}" from this checklist?`) && onRemove(item)}
          className="shrink-0 text-xs text-ink-faint hover:text-ink"
          aria-label={`Remove ${item.label}`}
        >
          Remove
        </button>
      </div>
    </li>
  )
}
