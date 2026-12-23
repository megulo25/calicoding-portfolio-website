# Shared by pr-agent-tick.sh and pr-agent-run.sh (sourced, run as root).
#
# Two users keep the tokens away from Claude:
#   pragent         the runner: clones, pushes, opens pull requests, talks to the site. Has the tokens.
#   pragent-claude  runs Claude Code on a checkout. Never has the GitHub or site token, and can't
#                   read the runner's files, its git data or /etc/pr-agent.env.
# Tokens reach a process only through its environment, never a command line, and only the
# variables listed for that user.
APP=/srv/pr-agent/app
WORK=/srv/pr-agent/work
RUNS=/srv/pr-agent/runs
CLAUDE_HOME=/srv/pr-agent-claude
RUNUSER=$(command -v runuser || echo /usr/sbin/runuser)

declare -A V=()
# dev-agents' settings: only its Claude sign-in, never its GitHub token.
if [ -f /etc/dev-agents.env ]; then
  while IFS= read -r line; do
    [[ "$line" =~ ^(CLAUDE_CODE_OAUTH_TOKEN|ANTHROPIC_API_KEY)=(.+)$ ]] && V[${BASH_REMATCH[1]}]=${BASH_REMATCH[2]}
  done < /etc/dev-agents.env
fi
if [ -f /etc/pr-agent.env ]; then
  while IFS= read -r line; do
    [[ "$line" =~ ^([A-Za-z0-9_]+)=(.+)$ ]] && V[${BASH_REMATCH[1]}]=${BASH_REMATCH[2]}
  done < /etc/pr-agent.env
fi

RUNNER_VARS=(GH_TOKEN PR_AGENT_ACCESS_ID PR_AGENT_ACCESS_SECRET PR_AGENT_SITE PR_AGENT_MAX_OPEN PR_AGENT_MAX_TRIES
  PR_AGENT_GITHUB_API PR_AGENT_GIT_BASE PR_AGENT_DRY_RUN no_proxy NO_PROXY https_proxy HTTPS_PROXY)
CLAUDE_VARS=(CLAUDE_CODE_OAUTH_TOKEN ANTHROPIC_API_KEY PR_AGENT_MODEL PR_AGENT_MAX_USD PR_AGENT_TIMEOUT_MIN
  PR_AGENT_ALLOW_INSTALL no_proxy NO_PROXY https_proxy HTTPS_PROXY)

# run_as <user> <home> <list name> <command...>: a clean environment with only that list's variables.
run_as() {
  local user=$1 home=$2 list=$3; shift 3
  local -n names=$list
  (
    for v in $(compgen -e); do unset "$v" 2>/dev/null || true; done
    export HOME="$home" USER="$user" LANG=C.UTF-8 TZ="${V[TZ]:-America/Los_Angeles}"
    export PATH="$home/.local/bin:/usr/local/bin:/usr/bin:/bin"
    export PR_AGENT_ENV_FILE=/nonexistent PR_AGENT_WORK_DIR="$home/.cache/pr-agent"
    for n in "${names[@]}"; do
      if [ -n "${V[$n]:-}" ]; then export "$n=${V[$n]}"; fi
    done
    cd "$home"
    exec "$RUNUSER" -u "$user" -- "$@"
  )
}
