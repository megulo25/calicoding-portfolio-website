# PR agent

Turns items from the admin's **Pulse** board and **Gaps** tab into pull requests on the client repos, for Megulo to review and merge.

Each run it:

1. asks meguloabebe.com for the queue, best first: open client requests on the Pulse board, then Pulse tasks for all projects, then important and recommended gaps. Gaps marked done or **Not for this project**, and **Check it fits** gaps, are never picked;
2. notes which of its earlier pull requests were merged or closed (a merged gap is marked done; a merged Pulse request or task is marked done on the board; a closed one is never tried again);
3. stops if `PR_AGENT_MAX_OPEN` of its pull requests (3) are still waiting on review;
4. takes the first item: clones the repo, clones one or two projects that already have the feature as an example, and lets Claude Code make the change on a new `pr-agent/...` branch;
5. pushes the branch, opens a pull request labelled `pr-agent`, and tells the site, so the gap shows **Pull request open** and the Pulse project shows a work item with the link.

If Claude Code finds the item needs something only Megulo can give (an account like Sentry, a key, a decision), the gap shows what it needs and it isn't tried again until **Let it try again** is pressed. A failed try is retried after a week. A run tries at most `PR_AGENT_MAX_TRIES` items (2).

**What it never does:** merge, deploy, release, publish to an app store or change a live site. Claude Code never sees the GitHub token or the site token: `run.mjs` does all pushing and talking to GitHub and the site, and Claude Code isn't allowed to commit, push, run `gh`, or fetch web pages. The agent's site token reaches only `/api/admin/agent/*`, nothing else in the admin.

## Setup on the home server (next to dev-agents)

It runs as the `devagents` user with dev-agents' Claude Code, and by default uses the same Max plan token. Its own tokens live in `/etc/pr-agent.env` (root only).

One command installs it and asks for the tokens (typed answers aren't shown):

```sh
ssh -t server 'sudo bash -c "$(curl -fsSL https://raw.githubusercontent.com/megulo25/calicoding-portfolio-website/main/tools/pr-agent/server/pr-agent-install.sh)"'
```

It asks for:

1. **GitHub token:** fine-grained, the client repos, Contents and Pull requests read and write (Issues and Commit statuses don't hurt).
2. **Site token:** in Cloudflare Zero Trust, Access › Service credentials › Service Tokens, a token named `pr-agent`: its Client ID and Client Secret. Send Claude the Client ID only, so it's allowed on the admin and set as `AGENT_TOKEN_ID`.
3. **Claude token:** leave empty to use the dev-agents Max plan token, or paste one from `claude setup-token`.

Leave any answer empty to keep what's saved, and add the rest later with `sudo /srv/dev-agents/pr-agent/pr-agent-set-secrets.sh`. It ends with a check of each token.

The site side only answers once the admin changes are released (see RELEASING.md) and `AGENT_TOKEN_ID` is set.

By hand:

- `sudo /srv/dev-agents/pr-agent/pr-agent-run.sh --queue`: the queue (changes nothing)
- `sudo /srv/dev-agents/pr-agent/pr-agent-run.sh`: one real run. Log: `/srv/dev-agents/pr-agent/work/log.txt`

Settings in `/etc/pr-agent.env`: `PR_AGENT_MAX_OPEN` (3), `PR_AGENT_MAX_TRIES` (2), `PR_AGENT_MODEL` (claude-opus-5-6), `PR_AGENT_ALLOW_INSTALL=1` to let it run the repo's own lockfile install so it can run tests.

After changing run.mjs, prompt.md or anything in `server/`, rebuild the installer: `bash tools/pr-agent/server/build-installer.sh`.

## On a schedule (only once Megulo says yes)

The installer leaves the schedule off. To turn it on, every morning at about 10:00:

```sh
ssh -t server 'sudo systemctl enable --now pr-agent.timer'
```

Off again: `sudo systemctl disable --now pr-agent.timer`.

## Reviews

Pull requests it opens go through the repo's Claude review agents (code, security, privacy, merge readiness) where `.github/workflows/claude-pr-agents.yml` is set up, like any other pull request.
