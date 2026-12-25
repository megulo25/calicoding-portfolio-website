#!/usr/bin/env node
// PR agent: turns items from the admin's Pulse board and Gaps tab into pull
// requests on the client repos, for Megulo to review and merge.
//
// One run:
//   1. asks meguloabebe.com for the queue (open Pulse requests, Pulse tasks for
//      all projects, important and recommended gaps; never "Not for this
//      project" or "Check it fits" gaps);
//   2. notes which of its earlier pull requests Megulo merged or closed;
//   3. stops if PR_AGENT_MAX_OPEN of its pull requests are still open;
//   4. takes the first item: clones the repo, lets Claude Code make the change
//      on a new branch, then pushes the branch and opens a pull request;
//   5. tells the site, so the gap or Pulse item links to the pull request.
//
// It never merges, deploys, releases or changes a live site. Claude Code never
// sees the GitHub token or the site token: this script does all pushing and
// talking to GitHub and the site itself.
//
// Settings come from the environment, or from ~/.config/pr-agent/env (see
// README.md). Zero dependencies: Node 20+, git, and Claude Code (`claude`).
//
//   node run.mjs              one run
//   node run.mjs --queue      print the queue and stop (changes nothing)
//   node run.mjs --dry-run    make the change locally, but don't push or tell the site

import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, rmSync, appendFileSync, writeFileSync, chmodSync } from "node:fs"
import { homedir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const args = new Set(process.argv.slice(2))
const QUEUE_ONLY = args.has("--queue")
const DRY_RUN = args.has("--dry-run")

// ------------------------------------------------------------------ settings

function loadEnvFile(path) {
  if (!existsSync(path)) return
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line)
    if (!m || line.trim().startsWith("#")) continue
    const value = m[2].replace(/^(['"])(.*)\1$/, "$2")
    if (process.env[m[1]] === undefined) process.env[m[1]] = value
  }
}
loadEnvFile(process.env.PR_AGENT_ENV_FILE || join(homedir(), ".config", "pr-agent", "env"))

const env = process.env
const SITE = (env.PR_AGENT_SITE || "https://meguloabebe.com").replace(/\/+$/, "")
const MAX_OPEN = Number(env.PR_AGENT_MAX_OPEN || 3)
const MAX_TRIES = Number(env.PR_AGENT_MAX_TRIES || 2)
const MODEL = env.PR_AGENT_MODEL || "opus"
const BUDGET = env.PR_AGENT_MAX_USD || "15"
const TIMEOUT_MIN = Number(env.PR_AGENT_TIMEOUT_MIN || 45)
const ALLOW_INSTALL = env.PR_AGENT_ALLOW_INSTALL === "1"
const WORK = env.PR_AGENT_WORK_DIR || join(homedir(), ".cache", "pr-agent")
const LOG = join(WORK, "log.txt")
const BRANCH_PREFIX = "pr-agent/"
// For testing against stand-ins only.
const GITHUB_API = (env.PR_AGENT_GITHUB_API || "https://api.github.com").replace(/\/+$/, "")
const GIT_BASE = (env.PR_AGENT_GIT_BASE || "https://github.com").replace(/\/+$/, "")
const LABEL = "pr-agent"

function need(name) {
  if (!env[name]) fail(`${name} isn't set. See tools/pr-agent/README.md.`)
  return env[name]
}

function fail(message) {
  log(`stopped: ${message}`)
  console.error(`pr-agent: ${message}`)
  process.exit(1)
}

function log(message) {
  mkdirSync(WORK, { recursive: true })
  appendFileSync(LOG, `${new Date().toISOString()} ${message}\n`)
  console.log(message)
}

// ------------------------------------------------------------------ the site

async function site(path, body) {
  const res = await fetch(`${SITE}/api/admin/agent/${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      "CF-Access-Client-Id": need("PR_AGENT_ACCESS_ID"),
      "CF-Access-Client-Secret": need("PR_AGENT_ACCESS_SECRET"),
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual",
  })
  const type = res.headers.get("content-type") || ""
  if (!type.includes("application/json")) {
    throw new Error(`The site answered ${res.status} without JSON: the Access token may be wrong or not allowed on the admin yet.`)
  }
  const data = await res.json()
  if (!res.ok) throw new Error(`Site: ${data.error || res.status}`)
  return data
}

// ------------------------------------------------------------------ GitHub

async function github(path, { method = "GET", body } = {}) {
  const res = await fetch(`${GITHUB_API}/${path}`, {
    method,
    headers: {
      authorization: `Bearer ${need("GH_TOKEN")}`,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "user-agent": "pr-agent",
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  const data = text ? JSON.parse(text) : null
  if (!res.ok) {
    const err = new Error(`GitHub ${method} ${path}: ${res.status} ${data?.message || ""}`)
    err.status = res.status
    throw err
  }
  return data
}

/** git with the token in the environment only (never in a URL, a file or the process list). */
function git(cwd, ...gitArgs) {
  const auth = Buffer.from(`x-access-token:${need("GH_TOKEN")}`).toString("base64")
  const res = spawnSync("git", gitArgs, {
    cwd,
    encoding: "utf8",
    env: {
      ...cleanEnv(),
      GIT_TERMINAL_PROMPT: "0",
      GIT_CONFIG_COUNT: "1",
      GIT_CONFIG_KEY_0: "http.https://github.com/.extraheader",
      GIT_CONFIG_VALUE_0: `AUTHORIZATION: basic ${auth}`,
    },
  })
  if (res.status !== 0) throw new Error(`git ${gitArgs[0]} failed: ${(res.stderr || res.stdout).trim().slice(0, 500)}`)
  return res.stdout.trim()
}

/** The environment without any of the agent's secrets, for git and Claude Code. */
function cleanEnv() {
  const out = { ...env }
  for (const key of Object.keys(out)) {
    if (/^(GH_TOKEN|GITHUB_TOKEN|PR_AGENT_ACCESS_|SUDO_)/.test(key)) delete out[key]
  }
  return out
}

// ------------------------------------------------------------------ helpers

function slugify(text) {
  return text.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50)
}

const SECRET_PATTERNS = [
  /AKIA[0-9A-Z]{16}/,
  /\bsk-(?:ant-|live_|test_)?[A-Za-z0-9_-]{20,}/,
  /\bgh[pousr]_[A-Za-z0-9]{30,}/,
  /\bgithub_pat_[A-Za-z0-9_]{40,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/,
]

/** Lines the change adds that look like a real key, so nothing secret gets pushed. */
function secretsIn(diff) {
  return diff
    .split("\n")
    .filter((l) => l.startsWith("+") && !l.startsWith("+++"))
    .filter((l) => SECRET_PATTERNS.some((p) => p.test(l))).length
}

// ------------------------------------------------------------------ one item
//
// An item goes through three steps. Only the first and last hold the tokens:
//   prepare (tokens): clone the repo and examples, make the branch, write the prompt
//   claude  (no tokens): Claude Code edits the checkout and writes result.json
//   finish  (tokens): commit what changed, push, open the pull request, tell the site
// On the server each step runs as its own process, and the Claude step runs as a
// separate user that can't read the git data, the tokens or the runner's files
// (see server/pr-agent-tick.sh). Here in one process, they simply run in order.
//
// The repo's git data lives outside the checkout (--separate-git-dir), so
// nothing Claude writes in the checkout can change how git behaves in "finish".

const SAFE_GIT = ["-c", "core.hooksPath=/dev/null", "-c", "core.fsmonitor=false", "-c", "protocol.file.allow=user"]

function repoGit(state, ...gitArgs) {
  return git(state.runDir, "--git-dir", state.gitDir, "--work-tree", state.repoDir, ...SAFE_GIT, ...gitArgs)
}

function promptFor(item, repoDir, examples, resultFile) {
  const template = readFileSync(join(HERE, "prompt.md"), "utf8")
  const lines = [
    `Item: ${item.title}`,
    `Kind: ${item.source === "gap" ? `feature gap (${item.priority})` : item.source === "request" ? "client request from the Pulse board" : "Pulse task for all projects"}`,
    `Project: ${item.project.name} (repo ${item.repo})`,
  ]
  if (item.details) lines.push(`Details: ${item.details}`)
  if (item.now) lines.push(`What this project has now: ${item.now}`)
  for (const e of examples) lines.push(`Example to follow: ${e.name} already has it (${e.how}). Its code is checked out read-only at ${e.dir}.`)
  return template
    .replace("{{ITEM}}", lines.join("\n"))
    .replace("{{REPO_DIR}}", repoDir)
    .replace("{{RESULT_FILE}}", resultFile)
}

/** Clones and branches. Returns the state the other two steps need. */
async function prepare(item, runDir, gitDir) {
  mkdirSync(runDir, { recursive: true })
  const repoDir = join(runDir, "repo")
  const meta = await github(`repos/${item.repo}`)
  const base = meta.default_branch
  git(runDir, ...SAFE_GIT, "clone", "--depth", "50", "--branch", base, "--separate-git-dir", gitDir, `${GIT_BASE}/${item.repo}.git`, repoDir)
  rmSync(join(repoDir, ".git"), { force: true }) // the pointer file; every git call names --git-dir itself

  const examples = []
  for (const e of item.examples.filter((x) => x.repo && x.repo !== item.repo).slice(0, 2)) {
    const dir = join(runDir, "examples", slugify(e.name))
    try {
      git(runDir, ...SAFE_GIT, "clone", "--depth", "1", `${GIT_BASE}/${e.repo}.git`, dir)
      rmSync(join(dir, ".git"), { recursive: true, force: true })
      examples.push({ ...e, dir })
    } catch (err) {
      log(`  couldn't clone example ${e.repo}: ${err.message}`)
    }
  }

  const stamp = new Date().toISOString().slice(0, 10)
  let branch = `${BRANCH_PREFIX}${slugify(`${item.project.id}-${item.title}`)}`
  try {
    await github(`repos/${item.repo}/branches/${encodeURIComponent(branch)}`)
    branch += `-${stamp}`
  } catch (err) {
    if (err.status !== 404) throw err
  }
  const state = { item, base, branch, runDir, repoDir, gitDir, resultFile: join(runDir, "result.json"), examples }
  repoGit(state, "checkout", "-q", "-b", branch)
  writeFileSync(join(runDir, "prompt.txt"), promptFor(item, repoDir, examples, state.resultFile))
  log(`  working on "${item.title}" in ${item.repo} (${branch})`)
  return state
}

/** Claude Code makes the change. Needs no token but Claude's own; refuses to run with the others present. */
function claudeStep(runDir) {
  if (Object.keys(env).some((k) => /^(GH_TOKEN|GITHUB_TOKEN|PR_AGENT_ACCESS_)/.test(k))) {
    throw new Error("The Claude step must run without the GitHub and site tokens.")
  }
  const prompt = readFileSync(join(runDir, "prompt.txt"), "utf8")
  const examplesDir = join(runDir, "examples")
  const allowed = [
    "Read", "Glob", "Grep", "Edit", "Write", "TodoWrite", "Bash(ls:*)", "Bash(cat:*)",
    "Bash(npm run:*)", "Bash(npm test:*)", "Bash(npx tsc:*)", "Bash(npx eslint:*)", "Bash(npx vitest:*)", "Bash(npx jest:*)",
    "Bash(bun run:*)", "Bash(bun test:*)", "Bash(pnpm run:*)", "Bash(pnpm test:*)", "Bash(node:*)",
    "Bash(python3:*)", "Bash(swift:*)", "Bash(./gradlew:*)",
  ]
  if (ALLOW_INSTALL) allowed.push("Bash(npm ci:*)", "Bash(bun install --frozen-lockfile:*)", "Bash(pnpm install --frozen-lockfile:*)")
  const res = spawnSync(
    "claude",
    [
      "-p", prompt,
      "--model", MODEL,
      "--output-format", "json",
      "--permission-mode", "acceptEdits",
      "--allowedTools", ...allowed,
      "--disallowedTools", "Bash(git:*)", "Bash(gh:*)", "Bash(curl:*)", "Bash(wget:*)", "WebFetch",
      "--add-dir", runDir, ...(existsSync(examplesDir) ? ["--add-dir", examplesDir] : []),
      "--setting-sources", "user",
      "--strict-mcp-config",
      "--max-budget-usd", BUDGET,
    ],
    { cwd: join(runDir, "repo"), encoding: "utf8", env: cleanEnv(), timeout: TIMEOUT_MIN * 60 * 1000, maxBuffer: 64 * 1024 * 1024 },
  )
  let cost = null
  try {
    const out = JSON.parse(res.stdout)
    cost = typeof out.total_cost_usd === "number" ? out.total_cost_usd : null
  } catch {}
  if (cost !== null) log(`  Claude Code cost: $${cost.toFixed(2)}`)
  if (res.error) writeFileSync(join(runDir, "claude-error.txt"), `Claude Code didn't finish: ${res.error.message}`)
}

/** Commits, pushes and opens the pull request. Returns the outcome for the site. */
async function finish(state) {
  const { item, runDir, branch, base } = state
  if (existsSync(join(runDir, "claude-error.txt"))) return { state: "failed", note: readFileSync(join(runDir, "claude-error.txt"), "utf8").slice(0, 400) }
  let result
  try {
    result = JSON.parse(readFileSync(state.resultFile, "utf8"))
  } catch {
    return { state: "failed", note: "The agent finished without writing its result." }
  }
  const note = String(result.note || "").slice(0, 400)
  if (result.status === "blocked") return { state: "blocked", note: note || "Needs something from Megulo." }
  if (result.status !== "done") return { state: "failed", note: note || "The agent couldn't finish the change." }

  repoGit(state, "add", "-A", "--", ".", ":(exclude).git")
  const diff = repoGit(state, "diff", "--cached")
  if (!diff) return { state: "failed", note: "The agent said it was done but changed nothing." }
  if (secretsIn(diff)) return { state: "blocked", note: "The change looked like it contained a key, so it wasn't pushed. Have a look by hand." }

  const title = String(result.title || item.title).slice(0, 120)
  const summary = String(result.summary || "").slice(0, 20000)
  repoGit(state, "-c", "user.name=PR agent", "-c", "user.email=pr-agent@users.noreply.github.com", "-c", "commit.gpgsign=false", "commit", "-q", "--no-verify", "-m", title)

  if (DRY_RUN) {
    log(`  dry run: committed locally in ${state.gitDir}, not pushed`)
    return { state: "dry-run" }
  }

  repoGit(state, "push", "-q", "--no-verify", "origin", `HEAD:refs/heads/${branch}`)
  const source = item.source === "gap" ? `the ${item.priority} gap "${item.title}" on the admin's Gaps tab` : item.source === "request" ? `the client request "${item.title}" on the Pulse board` : `the Pulse task "${item.title}"`
  const body = [
    summary,
    "",
    "---",
    `Opened by the PR agent from ${source}. It never merges or deploys: merging is yours.`,
    "",
    "🤖 Generated with [Claude Code](https://claude.com/claude-code)",
  ].join("\n")
  const pr = await github(`repos/${item.repo}/pulls`, { method: "POST", body: { title, head: branch, base, body } })
  try {
    await github(`repos/${item.repo}/issues/${pr.number}/labels`, { method: "POST", body: { labels: [LABEL] } })
  } catch {}
  log(`  opened ${pr.html_url}`)
  return { state: "open", pr: pr.html_url, note }
}

/** Tells the site what came of an item. True when the run should stop (a pull request was opened). */
async function record(item, outcome) {
  if (outcome.state === "dry-run") return true
  if (outcome.state === "open") {
    await site("claim", { key: item.key, pr: outcome.pr, note: outcome.note || "" })
    return true
  }
  await site("report", { key: item.key, state: outcome.state, note: outcome.note })
  log(`  ${outcome.state}: ${outcome.note}`)
  return false
}

// ------------------------------------------------------------------ main

/** Notes merged and closed pull requests. Returns how many are still open, and the queue. */
async function syncClaims() {
  const queue = await site("queue")
  let open = 0
  for (const [key, claim] of Object.entries(queue.claims)) {
    if (claim.state !== "open" || !claim.pr) continue
    const m = /github\.com\/([^/]+\/[^/]+)\/pull\/(\d+)$/.exec(claim.pr)
    if (!m) continue
    try {
      const pr = await github(`repos/${m[1]}/pulls/${m[2]}`)
      if (pr.merged_at) {
        await site("report", { key, state: "merged" })
        log(`  merged: ${claim.pr}`)
      } else if (pr.state === "closed") {
        await site("report", { key, state: "closed" })
        log(`  closed without merging: ${claim.pr}`)
      } else open++
    } catch (err) {
      open++
      log(`  couldn't check ${claim.pr}: ${err.message}`)
    }
  }
  return { open, queue }
}

function argValue(name) {
  const all = process.argv.slice(2)
  const i = all.indexOf(name)
  return i >= 0 ? all[i + 1] : undefined
}

/** The server's three-step mode: node run.mjs --phase prepare|claude|finish --run <dir> --state <file>. */
async function phase(name) {
  const runDir = argValue("--run")
  const stateFile = argValue("--state")
  if (!runDir) fail("--run <dir> is needed")
  if (name === "claude") return claudeStep(runDir)
  if (!stateFile) fail("--state <file> is needed")

  if (name === "prepare") {
    // tried: items already attempted in this run, so a blocked one isn't picked twice.
    const tried = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, "utf8")).tried ?? [] : []
    const save = (s) => writeFileSync(stateFile, JSON.stringify({ ...s, tried }))
    if (!tried.length) {
      const { open } = await syncClaims()
      if (open >= MAX_OPEN) {
        log(`run ended: ${open} pull requests already waiting on review (limit ${MAX_OPEN})`)
        return save({ done: true })
      }
    }
    if (tried.length >= MAX_TRIES) return save({ done: true })
    const queue = await site("queue")
    const item = queue.items.find((i) => !tried.includes(i.key))
    if (!item) return save({ done: true })
    tried.push(item.key)
    try {
      save(await prepare(item, runDir, argValue("--git-dir") || join(dirname(stateFile), "git")))
    } catch (err) {
      await record(item, { state: "failed", note: String(err.message).slice(0, 400) })
      save({ done: false, skipped: true })
    }
    return
  }
  if (name === "finish") {
    const state = JSON.parse(readFileSync(stateFile, "utf8"))
    if (state.done || state.skipped) return
    let outcome
    try {
      outcome = await finish(state)
    } catch (err) {
      outcome = { state: "failed", note: String(err.message).slice(0, 400) }
    }
    const stop = await record(state.item, outcome)
    writeFileSync(stateFile, JSON.stringify({ done: stop, tried: state.tried }))
    return
  }
  fail(`unknown phase ${name}`)
}

async function main() {
  mkdirSync(WORK, { recursive: true })
  try {
    chmodSync(WORK, 0o700)
  } catch {}

  const phaseName = argValue("--phase")
  if (phaseName) return phase(phaseName)

  if (QUEUE_ONLY) {
    const queue = await site("queue")
    for (const i of queue.items) console.log(`${i.priority.padEnd(14)} ${i.project.name}: ${i.title}  [${i.key}]`)
    if (queue.unmatched.length) console.log(`\nPulse projects with no known repo (left out): ${queue.unmatched.join(", ")}`)
    const open = Object.entries(queue.claims).filter(([, c]) => c.state === "open")
    console.log(`\n${queue.items.length} items. ${open.length} pull requests open.`)
    return
  }

  // One process, all three steps in order (for a Mac or a quick test).
  need("GH_TOKEN")
  const { open, queue } = await syncClaims()
  log(`run started: ${queue.items.length} items in the queue`)
  if (open >= MAX_OPEN) {
    log(`run ended: ${open} pull requests already waiting on review (limit ${MAX_OPEN})`)
    return
  }
  let tries = 0
  for (const item of queue.items) {
    if (tries++ >= MAX_TRIES) break
    const stamp = new Date().toISOString().replace(/[:.]/g, "-")
    const runDir = join(WORK, "runs", `${stamp}-${slugify(item.title)}`)
    let outcome
    try {
      const state = await prepare(item, runDir, `${runDir}.git`)
      const saved = { ...env }
      for (const k of Object.keys(env)) if (/^(GH_TOKEN|GITHUB_TOKEN|PR_AGENT_ACCESS_)/.test(k)) delete env[k]
      try {
        claudeStep(runDir)
      } finally {
        Object.assign(env, saved)
      }
      outcome = await finish(state)
    } catch (err) {
      outcome = { state: "failed", note: String(err.message).slice(0, 400) }
    } finally {
      if (!DRY_RUN && env.PR_AGENT_KEEP_RUNS !== "1") {
        rmSync(runDir, { recursive: true, force: true })
        rmSync(`${runDir}.git`, { recursive: true, force: true })
      }
    }
    if (await record(item, outcome)) break
  }
  log("run ended")
}

main().catch((err) => fail(err.message))
