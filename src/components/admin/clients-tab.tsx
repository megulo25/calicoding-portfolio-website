"use client"

import { useEffect, useState } from "react"
import { formatUsd } from "@/data/pricing"
import { api, formatDate, type Client } from "./api"

export function ClientsTab() {
  const [clients, setClients] = useState<Client[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    api<{ clients: Client[] }>("/clients").then(
      (d) => alive && setClients(d.clients),
      (e: unknown) => alive && setError(e instanceof Error ? e.message : "Couldn't load clients."),
    )
    return () => {
      alive = false
    }
  }, [])

  const monthly = clients?.reduce((sum, c) => sum + (c.status === "active" ? c.monthly : 0), 0) ?? 0

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 className="text-xl">Active clients</h2>
        {clients && clients.length > 0 && (
          <p className="text-sm text-ink-muted">
            {clients.length} {clients.length === 1 ? "client" : "clients"} · {formatUsd(monthly)}/month
          </p>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      {clients === null && !error && <p className="mt-4 text-sm text-ink-muted">Loading…</p>}
      {clients?.length === 0 && <p className="mt-4 text-sm text-ink-muted">No Care Plan subscriptions yet.</p>}
      {clients && clients.length > 0 && (
        <div className="mt-4 overflow-x-auto rounded-[var(--radius-lg)] border border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface text-ink-muted">
              <tr>
                <th className="px-4 py-2.5 font-medium">Client</th>
                <th className="px-4 py-2.5 font-medium">Plan</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Started</th>
                <th className="px-4 py-2.5 font-medium">Minimum term</th>
                <th className="px-4 py-2.5 font-medium">Next charge</th>
              </tr>
            </thead>
            <tbody>
              {clients.map((c) => (
                <tr key={c.id} className="border-t border-line">
                  <td className="px-4 py-3">
                    <a href={c.dashboardUrl} target="_blank" rel="noopener noreferrer" className="font-medium underline-offset-4 hover:underline">
                      {c.name || c.email || "Unnamed"}
                    </a>
                    {c.name && c.email && <p className="text-xs text-ink-muted">{c.email}</p>}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {c.plan} <span className="text-ink-muted">· {formatUsd(c.monthly)}</span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {c.status === "active" ? "Active" : c.status.replace("_", " ")}
                    {c.cancelsAtPeriodEnd && <span className="text-ink-muted"> · cancelling</span>}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-ink-muted">{formatDate(c.startedAt)}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {c.minimumMonths === null
                      ? "—"
                      : c.monthsLeft === 0
                        ? "Complete"
                        : `${c.monthsLeft} of ${c.minimumMonths} months left`}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-ink-muted">{formatDate(c.renewsAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
