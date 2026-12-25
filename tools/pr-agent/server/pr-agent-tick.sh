#!/usr/bin/env bash
# One PR agent run (pr-agent.service runs this as root). Tries up to PR_AGENT_MAX_TRIES
# items and stops at the first pull request it opens. Each item:
#   1. prepare, as pragent (tokens): clone, branch, write the prompt
#   2. claude, as pragent-claude (no GitHub or site token): Claude Code edits the checkout
#   3. finish, as pragent (tokens): commit, push, open the pull request, tell the site
set -uo pipefail
[ "$(id -u)" -eq 0 ] || { echo "Run as root."; exit 1; }
. /srv/pr-agent/app/pr-agent-lib.sh

STATE=$WORK/state.json
RUN=$RUNS/current
GITDIR=$WORK/git
cleanup() { rm -rf "$RUN" "$GITDIR"; }
trap cleanup EXIT
rm -f "$STATE"

for _ in 1 2 3 4 5; do
  cleanup
  install -d -o pragent -g pragent -m 700 "$RUN"
  run_as pragent "$WORK" RUNNER_VARS node "$APP/run.mjs" --phase prepare --run "$RUN" --state "$STATE" --git-dir "$GITDIR" || exit 1
  grep -q '"done":true' "$STATE" && break
  grep -q '"skipped":true' "$STATE" && continue

  chown -R pragent-claude:pragent-claude "$RUN"
  run_as pragent-claude "$CLAUDE_HOME" CLAUDE_VARS node "$APP/run.mjs" --phase claude --run "$RUN" || true
  chown -R pragent:pragent "$RUN"

  run_as pragent "$WORK" RUNNER_VARS node "$APP/run.mjs" --phase finish --run "$RUN" --state "$STATE" --git-dir "$GITDIR" || exit 1
  grep -q '"done":true' "$STATE" && break
done
exit 0
