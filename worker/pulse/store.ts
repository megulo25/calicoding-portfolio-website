import { DurableObject } from "cloudflare:workers"
import { runCommand } from "./lib/commands.js"
import { normalizeData } from "./lib/validate.js"
import * as ops from "./lib/work.js"

/**
 * PulseStore holds the Pulse board: one JSON document, the same shape as the
 * local app's data/pulse.json. A Durable Object runs one request at a time, so
 * several agents writing at once can't overwrite each other (the local app
 * used a lock file for this).
 *
 * Kept from the local app:
 *  - a copy of the data before every save (the last MAX_BACKUPS);
 *  - a ledger of every project ever saved, so a project is never lost: if one
 *    goes missing from the data, it is put back with `restoredAt` set.
 */

const MAX_BACKUPS = 20
type Data = Record<string, unknown> & { projects: Array<Record<string, unknown>> }

export type PulseActionResult = { ok: true; result: unknown } | { ok: false; error: string }

export class PulseStore extends DurableObject {
  private async load(): Promise<Data> {
    const raw = await this.ctx.storage.get<unknown>("data")
    return (normalizeData(raw ?? {}) as { data: Data }).data
  }

  private async save(data: Data): Promise<void> {
    const ledger = (await this.ctx.storage.get<Record<string, Record<string, unknown>>>("ledger")) ?? {}
    const have = new Set(data.projects.map((p) => p.id))
    for (const [id, p] of Object.entries(ledger)) {
      if (!have.has(id)) data.projects.push({ ...p, restoredAt: new Date().toISOString() })
    }
    for (const p of data.projects) if (typeof p.id === "string") ledger[p.id] = p

    const previous = await this.ctx.storage.get<unknown>("data")
    const puts: Record<string, unknown> = { data, ledger, version: Date.now() }
    if (previous) puts[`backup:${new Date().toISOString()}`] = previous
    await this.ctx.storage.put(puts)

    const backups = [...(await this.ctx.storage.list({ prefix: "backup:" })).keys()].sort()
    const extra = backups.slice(0, Math.max(0, backups.length - MAX_BACKUPS))
    if (extra.length) await this.ctx.storage.delete(extra)
  }

  /** Runs fn on a copy of the data and saves only if it finishes without throwing. */
  private async mutate<T>(fn: (data: Data) => T): Promise<T> {
    const data = await this.load()
    const result = fn(data)
    await this.save(data)
    return result
  }

  async read(): Promise<{ data: Data; version: number }> {
    return { data: await this.load(), version: (await this.ctx.storage.get<number>("version")) ?? 0 }
  }

  async version(): Promise<number> {
    return (await this.ctx.storage.get<number>("version")) ?? 0
  }

  /** One `pulse` command from the terminal. Same output and exit codes as the local CLI. */
  async command(pos: string[], flags: Record<string, string | boolean>, envAgent: string): Promise<{ output: string; code: number }> {
    const data = await this.load()
    let changed: Data | null = null
    const store = {
      read: () => structuredClone(data),
      write: <T>(fn: (d: Data) => T): T => {
        const copy = structuredClone(data)
        const result = fn(copy)
        changed = copy
        return result
      },
    }
    const result = runCommand(store, { pos, flags, envAgent }) as { output: string; code: number }
    if (changed && result.code === 0) await this.save(changed)
    return result
  }

  /** Changes made from the admin page itself. Logged as "you". */
  async action(name: string, args: Record<string, unknown>): Promise<PulseActionResult> {
    const str = (v: unknown) => (typeof v === "string" ? v : "")
    try {
      const result = await this.mutate((d) => {
        if (name === "ask-done") return ops.finishAsk(d, str(args.id), { note: str(args.note), by: "you" })
        if (name === "task-add") {
          return ops.addTask(
            d,
            { title: str(args.title), details: str(args.details), kind: str(args.kind) || "all", includeNew: args.includeNew !== false },
            "you",
          )
        }
        if (name === "task-archive") return ops.archiveTask(d, str(args.id), "you")
        throw new ops.OpError("Unknown action.")
      })
      return { ok: true, result }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "That didn't work." }
    }
  }

  /**
   * Loads a whole board, such as the local app's data/pulse.json. Refuses to
   * replace a board that already has projects unless `replace` is set; the
   * board it replaces is kept as a backup either way.
   */
  async import(raw: unknown, replace: boolean): Promise<PulseActionResult> {
    const current = await this.load()
    if (current.projects.length && !replace) {
      return { ok: false, error: `The admin board already has ${current.projects.length} projects. Add --replace to overwrite it.` }
    }
    const { data, warnings } = normalizeData(raw) as { data: Data; warnings: unknown[] }
    if (!replace) await this.ctx.storage.delete("ledger")
    await this.save(data)
    return { ok: true, result: { projects: data.projects.length, warnings: warnings.length } }
  }
}
