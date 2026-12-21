// Feature gaps between client projects, for the admin Gaps tab.
//
// The inventory (what each project has, from reading its repo) lives in
// ADMIN_KV, not in this repo: the repo is public, and the inventory lists what
// each client project is missing, security items included. Upload it from the
// Gaps tab; the file is kept outside the repo.

import { looksSecret } from "../../src/data/secrets"
import type { Env } from "../env"
import { computeGaps, parseInventory, validStateChange, type GapState, type GapsReport, type Inventory } from "./compute"

const INVENTORY_KEY = "gaps:inventory"
/** One KV key holds every gap marked done or not needed: { "project|section.feature": state }. */
const STATE_KEY = "gaps:state"
const MAX_BYTES = 512 * 1024

async function loadInventory(env: Env): Promise<Inventory | null> {
  return (await env.ADMIN_KV.get(INVENTORY_KEY, "json")) as Inventory | null
}

async function loadStates(env: Env): Promise<Record<string, GapState>> {
  return ((await env.ADMIN_KV.get(STATE_KEY, "json")) as Record<string, GapState> | null) ?? {}
}

const EMPTY: GapsReport = { checkedOn: "", projects: [], missingEverywhere: [] }

export async function getGaps(env: Env): Promise<GapsReport> {
  const inventory = await loadInventory(env)
  return inventory ? computeGaps(inventory, await loadStates(env)) : EMPTY
}

/** Marks one gap done, not needed, or open again. */
export async function setGapState(env: Env, body: Record<string, unknown>): Promise<GapsReport | { error: string }> {
  const inventory = await loadInventory(env)
  if (!inventory) return { error: "Upload the inventory first." }
  const change = validStateChange(inventory, body)
  if ("error" in change) return change
  const states = await loadStates(env)
  if (change.state === "open") delete states[change.key]
  else states[change.key] = change.state
  await env.ADMIN_KV.put(STATE_KEY, JSON.stringify(states))
  return computeGaps(inventory, states)
}

/** Replaces the inventory. Gaps marked done or not needed stay marked. */
export async function putInventory(env: Env, raw: string): Promise<GapsReport | { error: string }> {
  if (raw.length > MAX_BYTES) return { error: "That file is too big for an inventory." }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { error: "That file isn't valid JSON." }
  }
  const inventory = parseInventory(parsed)
  if ("error" in inventory) return inventory
  const texts = inventory.projects.flatMap((p) => [p.stack ?? "", ...[p.ops, p.web, p.mobile].flatMap((s) => Object.values(s ?? {}).map((e) => e.e))])
  if (texts.concat(Object.values(inventory.notes ?? {})).some(looksSecret)) {
    return { error: "That file looks like it contains a key or password, so it wasn't saved." }
  }
  await env.ADMIN_KV.put(INVENTORY_KEY, JSON.stringify(inventory))
  return computeGaps(inventory, await loadStates(env))
}
