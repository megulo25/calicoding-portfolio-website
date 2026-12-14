import { HttpError, type Env } from "./env"

/**
 * The admin saves pricing by committing src/data/pricing.json to the repo.
 * The push to main runs the deploy workflow, which rebuilds the static site.
 */
export const PRICING_PATH = "src/data/pricing.json"

function headers(env: Env): HeadersInit {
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

export async function readRepoFile(env: Env, path: string): Promise<{ text: string; sha: string }> {
  const url = `https://api.github.com/repos/${env.GITHUB_REPO}/contents/${path}?ref=${encodeURIComponent(env.GITHUB_BRANCH)}`
  const res = await fetch(url, { headers: headers(env) })
  if (!res.ok) throw new HttpError(502, `GitHub: couldn't read ${path} (${res.status})`)
  const body = (await res.json()) as { content: string; sha: string }
  return { text: decodeBase64Utf8(body.content), sha: body.sha }
}

export async function writeRepoFile(
  env: Env,
  path: string,
  text: string,
  sha: string,
  message: string,
): Promise<{ commitUrl: string }> {
  const res = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/contents/${path}`, {
    method: "PUT",
    headers: { ...headers(env), "content-type": "application/json" },
    body: JSON.stringify({ message, content: encodeBase64Utf8(text), sha, branch: env.GITHUB_BRANCH }),
  })
  if (res.status === 409 || res.status === 422) {
    throw new HttpError(409, "Pricing changed somewhere else since you opened it. Reload and try again.")
  }
  if (!res.ok) throw new HttpError(502, `GitHub: couldn't save ${path} (${res.status})`)
  const body = (await res.json()) as { commit?: { html_url?: string } }
  return { commitUrl: body.commit?.html_url ?? "" }
}
