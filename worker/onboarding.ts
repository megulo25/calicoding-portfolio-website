import {
  SECTIONS_FOR,
  TEMPLATE,
  summarize,
  type ChecklistItem,
  type ItemStatus,
  type OnboardingClient,
  type OnboardingSummary,
  type ProjectKind,
  type SectionId,
} from "../src/data/onboarding"
import { HttpError, type Env } from "./env"

/**
 * Client onboarding checklists, one KV entry per client. Each entry's metadata
 * holds its summary, so the list view needs one KV list call and no reads.
 *
 * Nothing secret is stored here: clients grant access by invite, and the
 * checklist only records that it was received. Text that looks like a key,
 * token or password is refused on save.
 */

const PREFIX = "onboarding:"
const KINDS: ProjectKind[] = ["website", "mobile", "both"]
const SECTIONS: SectionId[] = ["basics", "website", "mobile", "both"]
const STATUSES: ItemStatus[] = ["needed", "asked", "received", "na"]

const SECRET_PATTERNS: RegExp[] = [
  /\b(sk|rk|pk)_(live|test)_[A-Za-z0-9]{8,}/, // Stripe keys
  /\bwhsec_[A-Za-z0-9]{8,}/, // Stripe webhook secrets
  /\bgh[pousr]_[A-Za-z0-9]{20,}/, // GitHub tokens
  /\bgithub_pat_[A-Za-z0-9_]{20,}/,
  /\bAKIA[0-9A-Z]{16}\b/, // AWS access keys
  /\bAIza[0-9A-Za-z_-]{30,}/, // Google API keys
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/, // Slack tokens
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, // JWTs
  /\b(password|passwd|pwd|passcode|api[ _-]?key|secret)\s*[:=]\s*\S+/i,
]

const now = () => Math.floor(Date.now() / 1000)

function newId(prefix: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8))
  return prefix + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
}

/** Trims and length-checks free text, and refuses anything that looks like a credential. */
/** True when text looks like a password, API key or token. Shared with Pulse. */
export function looksSecret(value: string): boolean {
  return SECRET_PATTERNS.some((p) => p.test(value))
}

function text(value: unknown, field: string, max: number, required = false): string {
  if (value === undefined || value === null) {
    if (required) throw new HttpError(400, `${field} is required.`)
    return ""
  }
  if (typeof value !== "string") throw new HttpError(400, `${field} must be text.`)
  const trimmed = value.trim()
  if (required && !trimmed) throw new HttpError(400, `${field} is required.`)
  if (trimmed.length > max) throw new HttpError(400, `${field} can be at most ${max} characters.`)
  if (SECRET_PATTERNS.some((p) => p.test(trimmed))) {
    throw new HttpError(
      400,
      `${field} looks like it contains a password or key. Keep those on your own computer; here, only note that access was given.`,
    )
  }
  return trimmed
}

function pick<T extends string>(value: unknown, allowed: readonly T[], field: string): T {
  if (typeof value === "string" && (allowed as readonly string[]).includes(value)) return value as T
  throw new HttpError(400, `${field} must be one of: ${allowed.join(", ")}.`)
}

function templateItems(kind: ProjectKind): ChecklistItem[] {
  return SECTIONS_FOR[kind].flatMap((section) =>
    TEMPLATE[section].map((label) => ({
      id: newId("i_"),
      section,
      label,
      status: "needed" as const,
      askedAt: null,
      receivedAt: null,
      note: "",
    })),
  )
}

function checkId(id: string): string {
  if (!/^c_[0-9a-f]{16}$/.test(id)) throw new HttpError(404, "No such client.")
  return id
}

async function load(env: Env, id: string): Promise<OnboardingClient> {
  const client = await env.ADMIN_KV.get<OnboardingClient>(PREFIX + checkId(id), "json")
  if (!client) throw new HttpError(404, "No such client.")
  return client
}

async function save(env: Env, client: OnboardingClient): Promise<OnboardingClient> {
  client.updatedAt = now()
  await env.ADMIN_KV.put(PREFIX + client.id, JSON.stringify(client), { metadata: summarize(client) })
  return client
}

function findItem(client: OnboardingClient, itemId: string): ChecklistItem {
  const item = client.items.find((i) => i.id === itemId)
  if (!item) throw new HttpError(404, "No such checklist item.")
  return item
}

export async function listOnboarding(env: Env): Promise<OnboardingSummary[]> {
  const summaries: OnboardingSummary[] = []
  let cursor: string | undefined
  do {
    const page = await env.ADMIN_KV.list<OnboardingSummary>(cursor ? { prefix: PREFIX, cursor } : { prefix: PREFIX })
    for (const key of page.keys) if (key.metadata) summaries.push(key.metadata)
    cursor = page.list_complete ? undefined : page.cursor
  } while (cursor)
  return summaries.sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function getOnboarding(env: Env, id: string): Promise<OnboardingClient> {
  return load(env, id)
}

export async function createOnboarding(env: Env, body: Record<string, unknown>): Promise<OnboardingClient> {
  const kind = pick(body.kind, KINDS, "Project type")
  const created = now()
  const client: OnboardingClient = {
    id: newId("c_"),
    name: text(body.name, "Client name", 120, true),
    contact: text(body.contact, "Contact", 200),
    kind,
    notes: text(body.notes, "Notes", 2000),
    createdAt: created,
    updatedAt: created,
    items: templateItems(kind),
  }
  return save(env, client)
}

export async function updateOnboarding(env: Env, id: string, body: Record<string, unknown>): Promise<OnboardingClient> {
  const client = await load(env, id)
  if ("name" in body) client.name = text(body.name, "Client name", 120, true)
  if ("contact" in body) client.contact = text(body.contact, "Contact", 200)
  if ("notes" in body) client.notes = text(body.notes, "Notes", 2000)
  return save(env, client)
}

export async function deleteOnboarding(env: Env, id: string): Promise<void> {
  await load(env, id)
  await env.ADMIN_KV.delete(PREFIX + id)
}

export async function addItem(env: Env, id: string, body: Record<string, unknown>): Promise<OnboardingClient> {
  const client = await load(env, id)
  if (client.items.length >= 100) throw new HttpError(400, "A checklist can have at most 100 items.")
  client.items.push({
    id: newId("i_"),
    section: pick(body.section, SECTIONS, "Section"),
    label: text(body.label, "Item", 300, true),
    status: "needed",
    askedAt: null,
    receivedAt: null,
    note: "",
  })
  return save(env, client)
}

export async function updateItem(
  env: Env,
  id: string,
  itemId: string,
  body: Record<string, unknown>,
): Promise<OnboardingClient> {
  const client = await load(env, id)
  const item = findItem(client, itemId)
  if ("label" in body) item.label = text(body.label, "Item", 300, true)
  if ("note" in body) item.note = text(body.note, "Note", 500)
  if ("status" in body) {
    const status = pick(body.status, STATUSES, "Status")
    if (status === "asked" && item.askedAt === null) item.askedAt = now()
    if (status === "needed") item.askedAt = null
    item.receivedAt = status === "received" ? (item.receivedAt ?? now()) : null
    item.status = status
  }
  return save(env, client)
}

export async function deleteItem(env: Env, id: string, itemId: string): Promise<OnboardingClient> {
  const client = await load(env, id)
  findItem(client, itemId)
  client.items = client.items.filter((i) => i.id !== itemId)
  return save(env, client)
}
