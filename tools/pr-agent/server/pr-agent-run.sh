#!/usr/bin/env bash
# Run the PR agent by hand with the service's settings:
#   sudo /srv/dev-agents/pr-agent/pr-agent-run.sh --queue     the queue, changes nothing
#   sudo /srv/dev-agents/pr-agent/pr-agent-run.sh              one real run (opens at most one pull request)
# The tokens are handed over in the environment only, never on a command line,
# so they don't show in the process list.
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "Run with sudo."; exit 1; }
names=()
for f in /etc/dev-agents.env /etc/pr-agent.env; do   # pr-agent's settings win
  [ -f "$f" ] || continue
  while IFS= read -r line; do
    [[ "$line" =~ ^([A-Z0-9_]+)=(.+)$ ]] || continue
    export "${BASH_REMATCH[1]}=${BASH_REMATCH[2]}"
    names+=("${BASH_REMATCH[1]}")
  done < "$f"
done
export HOME=/srv/dev-agents PR_AGENT_ENV_FILE=/nonexistent PR_AGENT_WORK_DIR=/srv/dev-agents/pr-agent/work \
  PATH=/srv/dev-agents/.local/bin:/usr/local/bin:/usr/bin:/bin
names+=(HOME PR_AGENT_ENV_FILE PR_AGENT_WORK_DIR PATH)
keep=$(IFS=,; echo "${names[*]}")
cd /srv/dev-agents/pr-agent
exec sudo -u devagents --preserve-env="$keep" node /srv/dev-agents/pr-agent/run.mjs "$@"
