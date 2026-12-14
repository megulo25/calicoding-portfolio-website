#!/usr/bin/env node
// pulse: the command coding agents use to keep the Pulse board up to date.
//
// The board now lives in the admin at meguloabebe.com/admin (Pulse tab). This
// file only reads the command line and sends it there; the commands, their
// output and their exit codes are the same as the local Pulse app's.
// Run `pulse help` for usage.
//
// Setup on the Mac (once): copy this file over ~/Projects/pulse/bin/pulse.js,
// so every agent keeps running the same path, and put the Access service
// token in ~/.config/pulse/token.json:
//   { "clientId": "....access", "clientSecret": "..." }
// then `chmod 600 ~/.config/pulse/token.json`. The token stays on the Mac.
// Environment overrides: PULSE_URL, PULSE_ACCESS_CLIENT_ID,
// PULSE_ACCESS_CLIENT_SECRET, PULSE_AGENT.
//
// Extra command (not in `pulse help`, for the move from the local app):
//   pulse import <path to pulse.json> [--replace]

import { readFileSync, statSync } from "node:fs"
import { homedir } from "node:os"
import path from "node:path"

const BASE = (process.env.PULSE_URL || "https://meguloabebe.com").replace(/\/+$/, "")
const TOKEN_FILE = path.join(homedir(), ".config", "pulse", "token.json")

function parse(argv) {
  const pos = []
  const flags = {}
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a.startsWith("--")) {
      const eq = a.indexOf("=")
      const key = (eq > 0 ? a.slice(2, eq) : a.slice(2)).replace(/-([a-z])/g, (_, c) => c.toUpperCase())
      if (eq > 0) flags[key] = a.slice(eq + 1)
      else if (i + 1 < argv.length && !argv[i + 1].startsWith("--")) flags[key] = argv[++i]
      else flags[key] = true
    } else pos.push(a)
  }
  return { pos, flags }
}

function token() {
  if (process.env.PULSE_ACCESS_CLIENT_ID && process.env.PULSE_ACCESS_CLIENT_SECRET) {
    return { clientId: process.env.PULSE_ACCESS_CLIENT_ID, clientSecret: process.env.PULSE_ACCESS_CLIENT_SECRET }
  }
  let raw
  try {
    raw = readFileSync(TOKEN_FILE, "utf8")
  } catch {
    return null
  }
  if (statSync(TOKEN_FILE).mode & 0o077) {
    console.error(`pulse: ${TOKEN_FILE} can be read by other users. Run: chmod 600 ${TOKEN_FILE}`)
  }
  const parsed = JSON.parse(raw)
  return parsed.clientId && parsed.clientSecret ? parsed : null
}

async function post(route, body) {
  const headers = { "content-type": "application/json" }
  const t = token()
  const local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)
  if (t) {
    headers["CF-Access-Client-Id"] = t.clientId
    headers["CF-Access-Client-Secret"] = t.clientSecret
  } else if (!local) {
    throw new Error(`No Pulse token yet. Put it in ${TOKEN_FILE} (see the top of this file).`)
  }
  let res
  try {
    res = await fetch(`${BASE}/api/admin/pulse/${route}`, { method: "POST", headers, body: JSON.stringify(body), redirect: "manual" })
  } catch (err) {
    throw new Error(`Couldn't reach ${BASE} (${err.cause?.code || err.message}). Nothing was saved.`)
  }
  const type = res.headers.get("content-type") || ""
  if (!type.includes("application/json")) {
    throw new Error(
      `The admin turned the request away (HTTP ${res.status}). Check the token in ${TOKEN_FILE} and that the Access app allows it.`,
    )
  }
  return { status: res.status, body: await res.json() }
}

async function main() {
  const { pos, flags } = parse(process.argv.slice(2))
  const envAgent = process.env.PULSE_AGENT || ""

  if (pos[0] === "import") {
    const file = pos[1]
    if (!file) throw Object.assign(new Error("Usage: pulse import <path to pulse.json> [--replace]"), { code: 2 })
    const data = JSON.parse(readFileSync(file, "utf8"))
    const { status, body } = await post("import", { data, replace: flags.replace === true })
    if (status !== 200) throw Object.assign(new Error(body.error || `Import failed (HTTP ${status}).`), { code: 2 })
    console.log(`Imported ${body.projects} projects into the admin board.${body.warnings ? ` ${body.warnings} records were fixed up on the way in.` : ""}`)
    return 0
  }

  const { status, body } = await post("cli", { pos, flags, agent: envAgent })
  if (typeof body.output !== "string") throw new Error(body.error || `The admin answered HTTP ${status}.`)
  if (body.output) (body.code === 0 ? console.log : console.error)(body.output)
  return body.code
}

main().then(
  (code) => process.exit(code),
  (err) => {
    console.error(`pulse: ${err.message}`)
    process.exit(err.code === 2 ? 2 : 1)
  },
)
