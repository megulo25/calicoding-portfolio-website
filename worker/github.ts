import { HttpError, type Env } from "./env"

/**
 * The admin saves pricing by committing src/data/pricing.json to the repo.
 * That lands on main and goes live with the next release (see RELEASING.md).
 */
export const PRICING_PATH = "src/data/pricing.json"

/** The save may or may not have reached the repo: GitHub's reply was lost and reading the file back didn't settle it. */
export class UnconfirmedWriteError extends HttpError {}

const CONFIRM_DELAYS_MS = [1000, 2000, 3000]

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function headers(env: Env): Record<string, string> {
  if (!env.GITHUB_TOKEN) throw new HttpError(503, "GitHub isn't connected yet: set the GITHUB_TOKEN secret.")
  return {
    authorization: `Bearer ${env.GITHUB_TOKEN}`,
    accept: "application/vnd.github+json",
    "x-github-api-version": "2022-11-28",
    "user-agent": "meguloabebe-admin",
  }
}

function decodeBase64Utf8(base64: string): string {
  const binary = atob(base64.replace(/\n/g, ""))
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

function encodeBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ""
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

/** The sha git gives a file with this text, which is what the contents API returns for it. */
async function blobSha(text: string): Promise<string> {
  const size = new TextEncoder().encode(text).length
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(`blob ${size}\0${text}`))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("")
}

export async function readRepoFile(env: Env, path: string): Promise<{ text: string; sha: string }> {
  const url = `https://api.github.com/repos/${env.GITHUB_REPO}/contents/${path}?ref=${encodeURIComponent(env.GITHUB_BRANCH)}`
  const res = await fetch(url, { headers: headers(env), cache: "no-store" })
  if (!res.ok) throw new HttpError(502, `GitHub: couldn't read ${path} (${res.status})`)
  const body = (await res.json()) as { content: string; sha: string }
  return { text: decodeBase64Utf8(body.content), sha: body.sha }
}

/**
 * After a write whose outcome GitHub didn't make clear, reads the file back to find out. A few
 * tries, since the commit can show up a moment after the failed reply.
 */
async function confirmWrite(env: Env, path: string, baseSha: string, newSha: string): Promise<"saved" | "not saved" | "unknown"> {
  let outcome: "not saved" | "unknown" = "unknown"
  for (const delay of CONFIRM_DELAYS_MS) {
    await sleep(delay)
    try {
      const { sha } = await readRepoFile(env, path)
      if (sha === newSha) return "saved"
      // Neither ours nor the old file: someone may have saved on top of ours.
      outcome = sha === baseSha ? "not saved" : "unknown"
    } catch (err) {
      console.error(`Couldn't read ${path} back after an unclear save`, err)
      outcome = "unknown"
    }
  }
  return outcome
}

/** Commits a file. Any error other than UnconfirmedWriteError means it was not saved. */
export async function writeRepoFile(
  env: Env,
  path: string,
  text: string,
  sha: string,
  message: string,
): Promise<{ sha: string; commitUrl: string }> {
  const newSha = await blobSha(text)
  const saved = { sha: newSha, commitUrl: `https://github.com/${env.GITHUB_REPO}/commits/${env.GITHUB_BRANCH}/${path}` }
  const request = {
    method: "PUT",
    headers: { ...headers(env), "content-type": "application/json" },
    body: JSON.stringify({ message, content: encodeBase64Utf8(text), sha, branch: env.GITHUB_BRANCH }),
  }
  const res = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/contents/${path}`, request).catch((err: unknown) => {
    console.error(`No reply from GitHub while saving ${path}`, err)
    return null
  })
  if (res?.status === 409 || res?.status === 422) {
    throw new HttpError(409, "Pricing changed somewhere else since you opened it. Reload and try again.")
  }
  if (!res?.ok) {
    const failure = `GitHub: couldn't save ${path} (${res?.status ?? "no reply"})`
    if (res && res.status >= 400 && res.status < 500) throw new HttpError(502, failure)
    // A dropped connection or a 5xx can come after GitHub made the commit.
    const outcome = await confirmWrite(env, path, sha, newSha)
    if (outcome === "not saved") throw new HttpError(502, failure)
    if (outcome === "unknown") {
      throw new UnconfirmedWriteError(502, "GitHub didn't confirm the save, so it may or may not have gone through. Reload to see what was saved.")
    }
    return saved
  }
  // The commit is made; an unreadable reply only costs us the direct link to it.
  const body = (await res.json().catch(() => null)) as { commit?: { html_url?: string } } | null
  return { ...saved, commitUrl: body?.commit?.html_url ?? saved.commitUrl }
}
