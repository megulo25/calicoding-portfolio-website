# Gaps tab: weekly repo scan

The admin Gaps tab compares client projects: when one project has a feature that
another lacks, the second gets a gap card naming the first. This folder keeps
that list current from the repos themselves.

## What lives where

| ADMIN_KV key | What it holds | Written by |
|---|---|---|
| `gaps:inventory` | What each project has (yes, partial, no, n/a per feature) | Gaps tab upload, or the weekly scan |
| `gaps:state` | Gaps marked **Done** or **Not for this project** (`"skip"`) | Gaps tab buttons |
| `gaps:seen` | When each gap first showed up, for the **New** mark | The Worker, on its own |
| `gaps:reported` | Gaps the weekly check has already told Megulo about (`{ key: date }`) | The weekly check |

None of this is committed: the repo is public and the inventory lists what each
client project is missing. Gap keys look like `ask-afri|mobile.crash_reporting`.

## The scan

```
bun tools/gaps/scan.ts --repos DIR --previous prev.json --out next.json \
  --states states.json --reported reported.json --summary summary.json
```

- `DIR` holds a checkout of each repo's main branch, named like the repo
  (see `projects.ts`).
- The scan only turns a "no" into "yes", when it finds the feature in code or
  config (`RULES` in `scan.ts`). It never turns a feature off, and it leaves
  "partial" alone, so a missed search can't reopen or invent a gap.
- `summary.json` lists features found, gaps **opened** (minus ones marked not
  for this project and ones in `gaps:reported`), gaps **closed**, and partial
  features where it found something, for a person to look at. Paths only, no
  file contents.

## Weekly check (run by Claude, not set up here)

1. Read `gaps:inventory`, `gaps:state` and `gaps:reported` from ADMIN_KV
   (namespace `9627bf29b79846b49c28dd2549827de1`) with the Cloudflare connector.
2. Shallow-clone each repo in `projects.ts` (main branch) and this repo, then run
   the scan.
3. For each feature found, open the file it names and confirm it really is that
   feature before trusting it. Drop any that aren't.
4. Write `next.json` to `gaps:inventory`. The Gaps tab updates on its next load:
   closed gaps drop off and opened ones show **New**.
5. If any gaps opened, tell Megulo which project lacks what and which project
   has it. Then add their keys to `gaps:reported`.
6. Change nothing in the client repos.

A new project, or a feature with no scan rule, still needs a full read of its
repo and a fresh upload on the Gaps tab.
