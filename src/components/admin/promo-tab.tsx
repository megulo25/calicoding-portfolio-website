"use client"

import { useEffect, useState } from "react"
import { PROMO_OFFER } from "@/data/pricing"
import { api, formatDate, type PromoCode } from "./api"

const STATUS_STYLE: Record<PromoCode["status"], string> = {
  unused: "bg-positive/15 text-positive",
  used: "bg-accent/15 text-accent",
  expired: "bg-line text-ink-muted",
  off: "bg-line text-ink-muted",
}

export function PromoTab() {
  const [codes, setCodes] = useState<PromoCode[] | null>(null)
  const [note, setNote] = useState("")
  const [days, setDays] = useState(PROMO_OFFER.validDays)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<PromoCode | null>(null)
  const [copied, setCopied] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    api<{ codes: PromoCode[] }>("/promo-codes").then(
      (d) => alive && setCodes(d.codes),
      (e: unknown) => alive && setError(e instanceof Error ? e.message : "Couldn't load codes."),
    )
    return () => {
      alive = false
    }
  }, [])

  async function create(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const { code } = await api<{ code: PromoCode }>("/promo-codes", { method: "POST", body: { note, days } })
      setCreated(code)
      setCodes((list) => [code, ...(list ?? [])])
      setNote("")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't create the code.")
    } finally {
      setBusy(false)
    }
  }

  async function turnOff(code: PromoCode) {
    if (!window.confirm(`Turn off ${code.code}? The client won't be able to use it.`)) return
    setError(null)
    try {
      const { code: updated } = await api<{ code: PromoCode }>(`/promo-codes/${code.id}/deactivate`, { method: "POST" })
      setCodes((list) => list?.map((c) => (c.id === updated.id ? updated : c)) ?? null)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't turn the code off.")
    }
  }

  async function copy(text: string) {
    await navigator.clipboard.writeText(text)
    setCopied(text)
    setTimeout(() => setCopied((c) => (c === text ? null : c)), 2000)
  }

  return (
    <div className="grid gap-10 lg:grid-cols-12">
      <div className="lg:col-span-4">
        <h2 className="text-xl">New code</h2>
        <p className="mt-2 text-sm text-ink-muted">
          {PROMO_OFFER.headline}: {PROMO_OFFER.detail} Each code works once, for a new client.
        </p>
        <form onSubmit={create} className="mt-5 space-y-4">
          <label className="block text-sm font-medium">
            Who it&apos;s for
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={200}
              placeholder="e.g. Addis Market, met at the expo"
              className="mt-1.5 w-full rounded-[var(--radius-md)] border border-line bg-bg px-3 py-2 text-sm font-normal focus:border-accent focus:outline-none"
            />
          </label>
          <label className="block text-sm font-medium">
            Days until it expires
            <input
              type="number"
              min={1}
              max={365}
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className="mt-1.5 w-28 rounded-[var(--radius-md)] border border-line bg-bg px-3 py-2 text-sm font-normal focus:border-accent focus:outline-none"
            />
          </label>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Creating…" : "Create code"}
          </button>
        </form>

        {created && (
          <div className="mt-6 rounded-[var(--radius-lg)] border border-positive/40 bg-surface p-4" role="status">
            <p className="text-sm text-ink-muted">New code</p>
            <p className="mt-1 font-mono text-lg font-semibold">{created.code}</p>
            <p className="mt-2 text-sm text-ink-muted">Send the client this link. The code is already filled in.</p>
            <p className="mt-1 break-all font-mono text-xs">{created.link}</p>
            <button type="button" className="btn btn-ghost mt-3" onClick={() => copy(created.link)}>
              {copied === created.link ? "Copied" : "Copy link"}
            </button>
          </div>
        )}
      </div>

      <div className="lg:col-span-8">
        <h2 className="text-xl">All codes</h2>
        {error && (
          <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
        {codes === null && !error && <p className="mt-4 text-sm text-ink-muted">Loading…</p>}
        {codes?.length === 0 && <p className="mt-4 text-sm text-ink-muted">No codes yet.</p>}
        {codes && codes.length > 0 && (
          <div className="mt-4 overflow-x-auto rounded-[var(--radius-lg)] border border-line">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface text-ink-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Code</th>
                  <th className="px-4 py-2.5 font-medium">For</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Expires</th>
                  <th className="px-4 py-2.5 font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {codes.map((c) => (
                  <tr key={c.id} className="border-t border-line">
                    <td className="px-4 py-3 font-mono whitespace-nowrap">{c.code}</td>
                    <td className="px-4 py-3 text-ink-muted">{c.note || "—"}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLE[c.status]}`}>{c.status}</span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-ink-muted">{formatDate(c.expiresAt)}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {c.status === "unused" && (
                        <>
                          <button type="button" className="text-sm underline underline-offset-4" onClick={() => copy(c.link)}>
                            {copied === c.link ? "Copied" : "Copy link"}
                          </button>
                          <button type="button" className="ml-4 text-sm text-ink-muted underline underline-offset-4 hover:text-ink" onClick={() => turnOff(c)}>
                            Turn off
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
