#!/usr/bin/env bash
# Run the PR agent by hand:
#   sudo /srv/pr-agent/app/pr-agent-run.sh --queue     the queue, changes nothing
#   sudo /srv/pr-agent/app/pr-agent-run.sh              one real run (opens at most one pull request)
# Log: /srv/pr-agent/work/.cache/pr-agent/log.txt
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "Run with sudo."; exit 1; }
if [ "${1:-}" = "--queue" ]; then
  . /srv/pr-agent/app/pr-agent-lib.sh
  run_as pragent "$WORK" RUNNER_VARS node "$APP/run.mjs" --queue
else
  exec /srv/pr-agent/app/pr-agent-tick.sh
fi
