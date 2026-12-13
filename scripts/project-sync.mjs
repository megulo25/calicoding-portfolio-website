// =============================================================================
// project-sync — what changed in each project's repo since the site last
// caught up with it.
//
//   bun run sync                 # every project
//   bun run sync addis-tab nexus # just these
//
// Reads scripts/project-sources.json. For each project it prints the commits
// made after the `syncedAt` day on every branch, and any screenshots or videos
// added or changed in that time. Nothing is modified. After updating a case study, set
// its `syncedAt` to today's date.
// =============================================================================

import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"

const ROOT = path.resolve(import.meta.dirname, "..")
const { projects } = JSON.parse(readFileSync(path.join(ROOT, "scripts/project-sources.json"), "utf8"))
const MEDIA = /\.(png|jpe?g|webp|gif|mp4|mov)$/i
const IGNORED = /(^|\/)(node_modules|\.next|dist|build|out|ios\/Pods|android\/app\/build|DerivedData)\//

const git = (repo, ...args) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8", maxBuffer: 64 << 20 }).trim()
const expand = (p) => p.replace(/^~(?=\/)/, os.homedir())

const only = process.argv.slice(2)
let stale = 0

for (const [slug, { repos, syncedAt }] of Object.entries(projects)) {
  if (only.length && !only.includes(slug)) continue
  // A bare date means "that day at the current time" to git, so pin the end of the day.
  const since = `${syncedAt} 23:59:59`
  const lines = []

  for (const raw of repos) {
    const repo = expand(raw)
    if (!existsSync(path.join(repo, ".git"))) {
      lines.push(`  ${raw}: not a git repository`)
      continue
    }
    const commits = git(repo, "log", "--all", `--since=${since}`, "--date=short", "--format=%ad %h %s")
    if (!commits) continue
    const media = [
      ...new Set(
        git(repo, "log", "--all", `--since=${since}`, "--diff-filter=AM", "--name-only", "--format=")
          .split("\n")
          .filter((f) => MEDIA.test(f) && !IGNORED.test(f)),
      ),
    ]
    const list = commits.split("\n")
    lines.push(`  ${raw}: ${list.length} commit${list.length === 1 ? "" : "s"}`)
    lines.push(...list.slice(0, 15).map((c) => `    ${c}`))
    if (list.length > 15) lines.push(`    … and ${list.length - 15} more`)
    if (media.length) {
      lines.push(`    New or changed media (${media.length}):`)
      lines.push(...media.slice(0, 20).map((f) => `      ${path.join(repo, f)}`))
      if (media.length > 20) lines.push(`      … and ${media.length - 20} more`)
    }
  }

  if (lines.length) {
    stale++
    console.log(`\n${slug} — last synced ${syncedAt}`)
    console.log(lines.join("\n"))
  }
}

console.log(stale ? `\n${stale} project${stale === 1 ? "" : "s"} changed since the site last caught up.` : "\nEvery project is up to date.")
