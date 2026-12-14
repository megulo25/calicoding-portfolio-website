#!/usr/bin/env node
// One-time setup that connects this Mac to Pulse on meguloabebe.com.
//
//   node tools/pulse/setup.mjs
//
// Run it from the portfolio repo. It asks before each change and can be run
// again safely. It:
//   1. installs the `pulse` command at ~/.config/pulse/pulse.mjs,
//   2. saves the Cloudflare Access service token in ~/.config/pulse/token.json
//      (readable only by you; the secret is typed hidden and never printed),
//   3. points the old ~/Projects/pulse/bin/pulse.js at the site too, so nothing
//      writes the local pulse.json any more (the old file is kept as a backup),
//   4. updates the Pulse section of ~/.claude/CLAUDE.md to use the new command
//      (a dated backup is kept),
//   5. checks that the site answers.
// Settings: PULSE_URL (default https://meguloabebe.com), PULSE_HOME (default
// your home folder; only for testing).

import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { createInterface } from "node:readline"
import { fileURLToPath } from "node:url"

const HOME = process.env.PULSE_HOME || homedir()
const HERE = path.dirname(fileURLToPath(import.meta.url))
const CONFIG = path.join(HOME, ".config", "pulse")
const CLIENT = path.join(CONFIG, "pulse.mjs")
const TOKEN_FILE = path.join(CONFIG, "token.json")
const OLD_CLI = path.join(HOME, "Projects", "pulse", "bin", "pulse.js")
const OLD_DATA = path.join(HOME, "Projects", "pulse", "data", "pulse.json")
const CLAUDE_MD = path.join(HOME, ".claude", "CLAUDE.md")
const SITE = (process.env.PULSE_URL || "https://meguloabebe.com").replace(/\/+$/, "")
const NOTE =
  "The board lives on my portfolio site (meguloabebe.com/admin, Pulse tab), and this command sends each update there. Never read or write a local pulse.json."

// ---------------------------------------------------------------- prompts

const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY })
const lines = rl[Symbol.asyncIterator]()
let hidden = false
const write = rl._writeToOutput?.bind(rl)
if (write) rl._writeToOutput = (s) => (hidden ? undefined : write(s))

async function ask(prompt, { secret = false } = {}) {
  process.stdout.write(prompt)
  hidden = secret
  const { value, done } = await lines.next()
  hidden = false
  if (secret) process.stdout.write("\n")
  if (done) throw new Error("Setup stopped: no more input.")
  return value.trim()
}

async function yes(prompt, fallback = true) {
  const answer = (await ask(`${prompt} ${fallback ? "[Y/n]" : "[y/N]"} `)).toLowerCase()
  return answer ? answer.startsWith("y") : fallback
}

const stamp = () => new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)
const step = (n, text) => console.log(`\n${n}. ${text}`)

// ---------------------------------------------------------------- steps

function installClient() {
  step(1, "The pulse command")
  mkdirSync(CONFIG, { recursive: true, mode: 0o700 })
  chmodSync(CONFIG, 0o700)
  copyFileSync(path.join(HERE, "pulse.mjs"), CLIENT)
  chmodSync(CLIENT, 0o755)
  console.log(`   Installed at ${CLIENT}`)
}

async function saveToken() {
  step(2, "The Cloudflare service token")
  if (existsSync(TOKEN_FILE)) {
    try {
      const t = JSON.parse(readFileSync(TOKEN_FILE, "utf8"))
      if (t.clientId && t.clientSecret) {
        chmodSync(TOKEN_FILE, 0o600)
        console.log(`   A token is already saved (Client ID ${t.clientId}).`)
        if (!(await yes("   Keep it?"))) return askToken()
        return t.clientId
      }
    } catch {
      // Unreadable file: ask for a new token below.
    }
  }
  return askToken()
}

async function askToken() {
  console.log("   Make it in Cloudflare Zero Trust: Access, Service credentials, Service Tokens,")
  console.log("   Create Service Token, named pulse-cli. Paste the two values it shows.")
  let clientId = ""
  while (!/^[A-Za-z0-9]+\.access$/.test(clientId)) {
    clientId = await ask("   Client ID (ends in .access): ")
    if (!/^[A-Za-z0-9]+\.access$/.test(clientId)) console.log("   That doesn't look like a Client ID. It ends in .access.")
  }
  let clientSecret = ""
  while (clientSecret.length < 20) {
    clientSecret = await ask("   Client Secret (hidden as you type): ", { secret: true })
    if (clientSecret.length < 20) console.log("   That looks too short for a Client Secret. Try again.")
  }
  writeFileSync(TOKEN_FILE, `${JSON.stringify({ clientId, clientSecret }, null, 2)}\n`, { mode: 0o600 })
  chmodSync(TOKEN_FILE, 0o600)
  console.log(`   Saved in ${TOKEN_FILE}, readable only by you.`)
  return clientId
}

async function retireOldCommand() {
  step(3, "The old local pulse command")
  if (!existsSync(OLD_CLI)) {
    console.log(`   Not found at ${OLD_CLI}, nothing to do.`)
    return
  }
  if (readFileSync(OLD_CLI, "utf8").includes("The board now lives in the admin")) {
    console.log("   Already points at the site.")
    return
  }
  console.log(`   ${OLD_CLI} still writes the local pulse.json.`)
  if (!(await yes("   Point it at the site instead, keeping the old one as pulse.local.js?"))) return
  copyFileSync(OLD_CLI, path.join(path.dirname(OLD_CLI), "pulse.local.js"))
  copyFileSync(CLIENT, OLD_CLI)
  console.log("   Done. Anything still using the old path now writes to the site.")
}

async function updateDirective() {
  step(4, "Your Claude instructions")
  if (!existsSync(CLAUDE_MD)) {
    console.log(`   ${CLAUDE_MD} not found. Add this line to the Pulse section of your instructions:`)
    console.log(`       PULSE="node ${CLIENT}"`)
    return
  }
  const before = readFileSync(CLAUDE_MD, "utf8")
  const lines = before.split("\n")
  const at = lines.findIndex((l) => /^\s*PULSE=".*pulse\.(js|mjs)"\s*$/.test(l))
  if (at < 0) {
    console.log("   No PULSE= line found in it. Add this line to its Pulse section:")
    console.log(`       PULSE="node ${CLIENT}"`)
    return
  }
  const indent = lines[at].match(/^\s*/)[0]
  const newLine = `${indent}PULSE="node ${CLIENT}"`
  const hasNote = before.includes(NOTE)
  if (lines[at] === newLine && hasNote) {
    console.log("   Already up to date.")
    return
  }
  console.log("   This change:")
  if (lines[at] !== newLine) {
    console.log(`   - ${lines[at].trim()}`)
    console.log(`   + ${newLine.trim()}`)
  }
  if (!hasNote) console.log(`   + ${NOTE}`)
  if (!(await yes("   Make it?"))) return
  const backup = `${CLAUDE_MD}.bak-${stamp()}`
  copyFileSync(CLAUDE_MD, backup)
  lines[at] = newLine
  if (!hasNote) lines.splice(at + 1, 0, "", NOTE)
  writeFileSync(CLAUDE_MD, lines.join("\n"))
  console.log(`   Updated. The old version is in ${backup}`)
  console.log("   Sessions already running read it only when they start again.")
}

function check(clientId) {
  step(5, "Checking the connection")
  const run = spawnSync(process.execPath, [CLIENT, "list"], {
    encoding: "utf8",
    env: { ...process.env, HOME, PULSE_URL: SITE },
  })
  const out = `${run.stdout || ""}${run.stderr || ""}`.trim()
  if (run.status === 0) {
    console.log("   Connected. The board on the site has:")
    console.log(out.split("\n").map((l) => `     ${l}`).join("\n"))
    if (/no projects/i.test(out) && existsSync(OLD_DATA)) {
      console.log(`\n   To bring your projects over, upload ${OLD_DATA}`)
      console.log("   on the Pulse tab, or run:")
      console.log(`     node ${CLIENT} import ${OLD_DATA}`)
    }
    return true
  }
  console.log("   The check didn't go through:")
  console.log(`     ${out.split("\n")[0]}`)
  console.log("   That's expected until the site side is switched on. Send Claude this Client ID")
  console.log("   (never the secret), then run this setup again to check:")
  console.log(`     ${clientId}`)
  return false
}

// ---------------------------------------------------------------- main

try {
  console.log(`Connecting this Mac to Pulse on ${SITE}`)
  installClient()
  const clientId = await saveToken()
  await retireOldCommand()
  await updateDirective()
  const ok = check(clientId)
  console.log(ok ? "\nAll set. Your agents' Pulse updates now go to the site." : "\nAlmost there: the last step is on the site's side.")
  console.log("If the old Pulse server is still running, you can stop it; its files stay as a backup.")
} catch (err) {
  console.error(`\n${err instanceof Error ? err.message : err}`)
  process.exitCode = 1
} finally {
  rl.close()
}
