# PR agent

Turns items from the admin's **Pulse** board and **Gaps** tab into pull requests on the client repos, for Megulo to review and merge.

Each run it:

1. asks meguloabebe.com for the queue, best first: open client requests on the Pulse board, then Pulse tasks for all projects, then important and recommended gaps. Gaps marked done or **Not for this project**, and **Check it fits** gaps, are never picked;
2. notes which of its earlier pull requests were merged or closed (a merged gap is marked done; a merged Pulse request or task is marked done on the board; a closed one is never tried again);
3. stops if `PR_AGENT_MAX_OPEN` of its pull requests (3) are still waiting on review;
4. takes the first item: clones the repo, clones one or two projects that already have the feature as an example, and lets Claude Code make the change on a new `pr-agent/...` branch;
5. pushes the branch, opens a pull request labelled `pr-agent`, and tells the site, so the gap shows **Pull request open** and the Pulse project shows a work item with the link.

If Claude Code finds the item needs something only Megulo can give (an account like Sentry, a key, a decision), the gap shows what it needs and it isn't tried again until **Let it try again** is pressed. A failed try is retried after a week. A run tries at most `PR_AGENT_MAX_TRIES` items (2).

**What it never does:** merge, deploy, release, publish to an app store or change a live site. On the server, Claude Code runs as its own user without the GitHub or site token; `run.mjs` does all pushing and talking to GitHub and the site, and Claude Code isn't allowed to run git, `gh`, `curl` or fetch web pages. The agent's site token reaches only `/api/admin/agent/*`, nothing else in the admin.

## Setup on the home server

Two users keep the tokens away from Claude:

- `pragent` runs the agent: it clones, pushes, opens pull requests and talks to the site, so it has the GitHub and site tokens.
- `pragent-claude` runs Claude Code on a checkout. It never has those tokens, can't read the runner's files, its git data or `/etc/pr-agent.env`, and the repo's git data isn't in the checkout it edits.

Each item runs in three steps, each its own process started by `pr-agent-tick.sh` (as root, from `pr-agent.service`): prepare as `pragent`, Claude Code as `pragent-claude`, finish as `pragent`. Tokens reach a process only through its environment, never a command line.

One command installs or updates it (it needs your server password), asks for the tokens, and turns on the daily run:

```sh
ssh -t server 'sudo apt-get install -y nodejs && sudo bash -c "$(curl -fsSL https://raw.githubusercontent.com/megulo25/calicoding-portfolio-website/main/tools/pr-agent/server/pr-agent-install.sh)" && sudo systemctl enable --now pr-agent.timer'
```

It asks for:

1. **GitHub token:** fine-grained, the client repos, Contents and Pull requests read and write.
2. **Site token:** the Cloudflare Access service token `pr-agent`: its Client ID and Client Secret. Send Claude the Client ID only, so it's allowed on the admin and set as `AGENT_TOKEN_ID`.
3. **Claude token:** leave empty to use the dev-agents Max plan token, or paste one from `claude setup-token`.

Leave any answer empty to keep what's saved; add the rest later with `sudo /srv/pr-agent/app/pr-agent-set-secrets.sh`. Until all are in place, each run stops at once.

By hand:

- `sudo /srv/pr-agent/app/pr-agent-run.sh --queue`: the queue (changes nothing)
- `sudo /srv/pr-agent/app/pr-agent-run.sh`: one real run. Log: `/srv/pr-agent/work/.cache/pr-agent/log.txt`

Settings in `/etc/pr-agent.env`: `PR_AGENT_MAX_OPEN` (3), `PR_AGENT_MAX_TRIES` (2), `PR_AGENT_MODEL` (claude-opus-5-6), `PR_AGENT_ALLOW_INSTALL=1` to let it run the repo's own lockfile install so it can run tests.

The daily run is about 10:00. Off: `sudo systemctl disable --now pr-agent.timer`.

After changing run.mjs, prompt.md or anything in `server/`, rebuild the installer: `bash tools/pr-agent/server/build-installer.sh`.

`node run.mjs` on its own runs all three steps in one process (for a quick test on a Mac). There, Claude Code runs as the same user as the runner, so use it only with tokens you'd be fine with Claude seeing.

## Reviews

Pull requests it opens go through the repo's Claude review agents (code, security, privacy, merge readiness) where `.github/workflows/claude-pr-agents.yml` is set up, like any other pull request.
