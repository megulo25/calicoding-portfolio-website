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
import { existsSync, mkdirSync, readFileSync, rmSync, appendFileSync, chmodSync } from "node:fs"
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

function runClaude(prompt, repoDir, runDir, exampleDirs) {
  const allowed = [
    "Read", "Glob", "Grep", "Edit", "Write", "TodoWrite",
    "Bash(git status:*)", "Bash(git diff:*)", "Bash(git log:*)", "Bash(git show:*)", "Bash(ls:*)", "Bash(cat:*)",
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
      "--disallowedTools", "Bash(git push:*)", "Bash(git commit:*)", "Bash(gh:*)", "Bash(curl:*)", "Bash(wget:*)", "WebFetch",
      "--add-dir", runDir, ...exampleDirs.flatMap((d) => ["--add-dir", d]),
      "--setting-sources", "user",
      "--strict-mcp-config",
      "--max-budget-usd", BUDGET,
    ],
    { cwd: repoDir, encoding: "utf8", env: cleanEnv(), timeout: TIMEOUT_MIN * 60 * 1000, maxBuffer: 64 * 1024 * 1024 },
  )
  let cost = null
  try {
    const out = JSON.parse(res.stdout)
    cost = typeof out.total_cost_usd === "number" ? out.total_cost_usd : null
  } catch {}
  if (res.error) return { error: `Claude Code didn't finish: ${res.error.message}`, cost }
  return { error: null, cost }
}

async function work(item) {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-")
  const runDir = join(WORK, "runs", `${stamp}-${slugify(item.title)}`)
  mkdirSync(runDir, { recursive: true })
  const repoDir = join(runDir, "repo")
  const resultFile = join(runDir, "result.json")
  try {
    const meta = await github(`repos/${item.repo}`)
    const base = meta.default_branch
    git(runDir, "clone", "--depth", "50", "--branch", base, `${GIT_BASE}/${item.repo}.git`, repoDir)

    const examples = []
    for (const e of item.examples.filter((x) => x.repo && x.repo !== item.repo).slice(0, 2)) {
      const dir = join(runDir, "examples", slugify(e.name))
      try {
        git(runDir, "clone", "--depth", "1", `${GIT_BASE}/${e.repo}.git`, dir)
        examples.push({ ...e, dir })
      } catch (err) {
        log(`  couldn't clone example ${e.repo}: ${err.message}`)
      }
    }

    let branch = `${BRANCH_PREFIX}${slugify(`${item.project.id}-${item.title}`)}`
    try {
      await github(`repos/${item.repo}/branches/${encodeURIComponent(branch)}`)
      branch += `-${stamp.slice(0, 10)}`
    } catch (err) {
      if (err.status !== 404) throw err
    }
    git(repoDir, "checkout", "-b", branch)

    log(`  working on "${item.title}" in ${item.repo} (${branch})`)
    const { error, cost } = runClaude(promptFor(item, repoDir, examples, resultFile), repoDir, runDir, examples.map((e) => e.dir))
    if (cost !== null) log(`  Claude Code cost: $${cost.toFixed(2)}`)
    if (error) return { state: "failed", note: error }

    let result
    try {
      result = JSON.parse(readFileSync(resultFile, "utf8"))
    } catch {
      return { state: "failed", note: "The agent finished without writing its result." }
    }
    const note = String(result.note || "").slice(0, 400)
    if (result.status === "blocked") return { state: "blocked", note: note || "Needs something from Megulo." }
    if (result.status !== "done") return { state: "failed", note: note || "The agent couldn't finish the change." }

    git(repoDir, "add", "-A")
    const diff = git(repoDir, "diff", "--cached")
    if (!diff) return { state: "failed", note: "The agent said it was done but changed nothing." }
    if (secretsIn(diff)) return { state: "blocked", note: "The change looked like it contained a key, so it wasn't pushed. Have a look by hand." }

    const title = String(result.title || item.title).slice(0, 120)
    const summary = String(result.summary || "").slice(0, 20000)
    git(repoDir, "-c", "user.name=PR agent", "-c", "user.email=pr-agent@users.noreply.github.com", "commit", "-q", "-m", title)

    if (DRY_RUN) {
      log(`  dry run: committed locally in ${repoDir}, not pushed`)
      return { state: "dry-run" }
    }

    git(repoDir, "push", "-q", "origin", `HEAD:refs/heads/${branch}`)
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
    return { state: "open", pr: pr.html_url, note: note }
  } finally {
    if (!DRY_RUN && env.PR_AGENT_KEEP_RUNS !== "1") rmSync(runDir, { recursive: true, force: true })
  }
}

// ------------------------------------------------------------------ main

async function main() {
  mkdirSync(WORK, { recursive: true })
  try {
    chmodSync(WORK, 0o700)
  } catch {}

  const queue = await site("queue")
  if (QUEUE_ONLY) {
    for (const i of queue.items) console.log(`${i.priority.padEnd(14)} ${i.project.name}: ${i.title}  [${i.key}]`)
    if (queue.unmatched.length) console.log(`\nPulse projects with no known repo (left out): ${queue.unmatched.join(", ")}`)
    const open = Object.entries(queue.claims).filter(([, c]) => c.state === "open")
    console.log(`\n${queue.items.length} items. ${open.length} pull requests open.`)
    return
  }
  need("GH_TOKEN")
  log(`run started: ${queue.items.length} items in the queue`)

  // What became of earlier pull requests.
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
  if (open >= MAX_OPEN) {
    log(`run ended: ${open} pull requests already waiting on review (limit ${MAX_OPEN})`)
    return
  }

  let tries = 0
  for (const item of queue.items) {
    if (tries >= MAX_TRIES) break
    tries++
    let outcome
    try {
      outcome = await work(item)
    } catch (err) {
      outcome = { state: "failed", note: String(err.message).slice(0, 400) }
    }
    if (outcome.state === "dry-run") break
    if (outcome.state === "open") {
      await site("claim", { key: item.key, pr: outcome.pr, note: outcome.note || "" })
      break
    }
    await site("report", { key: item.key, state: outcome.state, note: outcome.note })
    log(`  ${outcome.state}: ${outcome.note}`)
  }
  log("run ended")
}

main().catch((err) => fail(err.message))
