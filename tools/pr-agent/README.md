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

## Setup (once, on the home server or the Mac)

You need Node 20+, git, and Claude Code (`npm install -g @anthropic-ai/claude-code`).

1. **Site token.** In Cloudflare Zero Trust, Access › Service credentials › Service Tokens, create a token named `pr-agent`. Keep the Client Secret to yourself. Send the Client ID to Claude: it gets added as `AGENT_TOKEN_ID` in `wrangler.jsonc` and to the admin's Access app as a Service Auth rule.
2. **GitHub token.** Fine-grained personal access token, repository access: the client repos and this one. Permissions: Contents read and write, Pull requests read and write (Metadata read comes with it). Nothing else.
3. **Claude.** Either an Anthropic API key (pay per use), or `claude setup-token` for a token that uses your Claude plan's limits.
4. Put the files in place and write the settings file:

   ```sh
   mkdir -p ~/pr-agent ~/.config/pr-agent && chmod 700 ~/.config/pr-agent
   cp tools/pr-agent/run.mjs tools/pr-agent/prompt.md ~/pr-agent/
   touch ~/.config/pr-agent/env && chmod 600 ~/.config/pr-agent/env
   nano ~/.config/pr-agent/env
   ```

   ```sh
   PR_AGENT_ACCESS_ID=xxxx.access
   PR_AGENT_ACCESS_SECRET=...
   GH_TOKEN=github_pat_...
   ANTHROPIC_API_KEY=sk-ant-...        # or CLAUDE_CODE_OAUTH_TOKEN=... from `claude setup-token`
   # Optional:
   # PR_AGENT_MAX_OPEN=3               pull requests waiting on review before it pauses
   # PR_AGENT_MAX_TRIES=2              items tried per run
   # PR_AGENT_MODEL=opus
   # PR_AGENT_MAX_USD=15               spending cap per item (API key only)
   # PR_AGENT_ALLOW_INSTALL=1          let it run the repo's own `npm ci` / `bun install` to run tests
   ```

5. Check it can see the queue (changes nothing): `node ~/pr-agent/run.mjs --queue`
6. One real run: `node ~/pr-agent/run.mjs`. Log: `~/.cache/pr-agent/log.txt`.

## On a schedule (only once Megulo says yes)

```sh
mkdir -p ~/.config/systemd/user
cp tools/pr-agent/systemd/pr-agent.service tools/pr-agent/systemd/pr-agent.timer ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now pr-agent.timer
loginctl enable-linger "$USER"     # keeps it running when you're not signed in
```

Every morning at about 10:00. Stop it with `systemctl --user disable --now pr-agent.timer`.

## Reviews

Pull requests it opens go through the repo's Claude review agents (code, security, privacy, merge readiness) where `.github/workflows/claude-pr-agents.yml` is set up, like any other pull request.
