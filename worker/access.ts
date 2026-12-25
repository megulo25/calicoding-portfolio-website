import type { Env } from "./env"

/**
 * Cloudflare Access signs every request it lets through with a JWT. Access
 * already blocks everyone else at the edge; this check makes the Worker refuse
 * admin requests on its own too (for example on the workers.dev address, or if
 * the Access app were ever misconfigured), so it fails closed.
 */

interface AccessKey extends JsonWebKey {
  kid: string
}

let cachedKeys: { keys: AccessKey[]; fetchedAt: number } | null = null
const KEY_TTL_MS = 60 * 60 * 1000

function base64UrlToBytes(input: string): Uint8Array {
  const base64 = input.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(input.length / 4) * 4, "=")
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

function decodeJson(part: string): Record<string, unknown> {
  return JSON.parse(new TextDecoder().decode(base64UrlToBytes(part))) as Record<string, unknown>
}

async function accessKeys(teamDomain: string, forceRefresh: boolean): Promise<AccessKey[]> {
  if (!forceRefresh && cachedKeys && Date.now() - cachedKeys.fetchedAt < KEY_TTL_MS) return cachedKeys.keys
  const res = await fetch(`${teamDomain}/cdn-cgi/access/certs`)
  if (!res.ok) throw new Error(`Could not load Access keys (${res.status})`)
  const body = (await res.json()) as { keys?: AccessKey[] }
  cachedKeys = { keys: body.keys ?? [], fetchedAt: Date.now() }
  return cachedKeys.keys
}

function readCookie(request: Request, name: string): string | null {
  const cookie = request.headers.get("cookie") ?? ""
  for (const part of cookie.split(";")) {
    const [key, ...rest] = part.trim().split("=")
    if (key === name) return rest.join("=")
  }
  return null
}

/** Checks the Access JWT on a request and returns its claims, or null if it isn't valid. */
async function verifiedClaims(request: Request, env: Env): Promise<Record<string, unknown> | null> {
  const token = request.headers.get("cf-access-jwt-assertion") ?? readCookie(request, "CF_Authorization")
  if (!token || !env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) return null

  const [headerPart, payloadPart, signaturePart] = token.split(".")
  if (!headerPart || !payloadPart || !signaturePart) return null

  try {
    const header = decodeJson(headerPart)
    if (header.alg !== "RS256" || typeof header.kid !== "string") return null

    let jwk = (await accessKeys(env.ACCESS_TEAM_DOMAIN, false)).find((k) => k.kid === header.kid)
    // Access rotates its keys; refetch once if the kid is new to us.
    jwk ??= (await accessKeys(env.ACCESS_TEAM_DOMAIN, true)).find((k) => k.kid === header.kid)
    if (!jwk) return null

    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, [
      "verify",
    ])
    const valid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      base64UrlToBytes(signaturePart),
      new TextEncoder().encode(`${headerPart}.${payloadPart}`),
    )
    if (!valid) return null

    const payload = decodeJson(payloadPart)
    const now = Math.floor(Date.now() / 1000)
    const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud]
    // One AUD per Access application (meguloabebe.com, workers.dev), comma-separated.
    const allowed = env.ACCESS_AUD.split(",").map((a) => a.trim()).filter(Boolean)
    if (!audiences.some((a) => typeof a === "string" && allowed.includes(a))) return null
    if (payload.iss !== env.ACCESS_TEAM_DOMAIN) return null
    if (typeof payload.exp !== "number" || payload.exp < now) return null
    if (typeof payload.nbf === "number" && payload.nbf > now + 60) return null

    return payload
  } catch {
    return null
  }
}

/** Returns the signed-in admin's email, or null if the request isn't from them. */
export async function verifyAccess(request: Request, env: Env): Promise<string | null> {
  const claims = await verifiedClaims(request, env)
  const email = typeof claims?.email === "string" ? claims.email.toLowerCase() : ""
  return email && email === env.ADMIN_EMAIL.toLowerCase() ? email : null
}

/**
 * True when the request comes through the Access service token that the
 * `pulse` command on Megulo's Mac uses (its Client ID is PULSE_TOKEN_ID).
 * Access checks the token's secret at the edge and signs a JWT naming the
 * token; the secret itself never reaches this Worker. Off until PULSE_TOKEN_ID
 * is set.
 */
export async function verifyPulseToken(request: Request, env: Env): Promise<boolean> {
  return verifyServiceToken(request, env, env.PULSE_TOKEN_ID)
}

/**
 * True when the request comes through the Access service token of the PR
 * agent (tools/pr-agent), whose Client ID is AGENT_TOKEN_ID. Off until set.
 */
export async function verifyAgentToken(request: Request, env: Env): Promise<boolean> {
  return verifyServiceToken(request, env, env.AGENT_TOKEN_ID)
}

async function verifyServiceToken(request: Request, env: Env, clientId: string | undefined): Promise<boolean> {
  if (!clientId) return false
  const claims = await verifiedClaims(request, env)
  return typeof claims?.common_name === "string" && claims.common_name === clientId
}

/** Access check, plus a local-only shortcut for `wrangler dev`. */
export async function authorize(request: Request, env: Env): Promise<string | null> {
  const { hostname } = new URL(request.url)
  if (env.DEV_ADMIN_EMAIL && (hostname === "localhost" || hostname === "127.0.0.1")) {
    return env.DEV_ADMIN_EMAIL.toLowerCase() === env.ADMIN_EMAIL.toLowerCase() ? env.DEV_ADMIN_EMAIL : null
  }
  return verifyAccess(request, env)
}
