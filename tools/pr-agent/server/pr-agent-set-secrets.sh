#!/usr/bin/env bash
# Save the PR agent's tokens on the server. Run again any time to add or change one:
#   sudo /srv/pr-agent/app/pr-agent-set-secrets.sh
# Leave an answer empty to keep what's saved. Nothing you type is shown or printed.
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "Run with sudo."; exit 1; }
ENV=/etc/pr-agent.env
umask 077
touch "$ENV"
save() { # save NAME VALUE: replace or add one line
  local tmp; tmp=$(mktemp)
  grep -v "^$1=" "$ENV" > "$tmp" || true
  printf '%s=%s\n' "$1" "$2" >> "$tmp"
  cat "$tmp" > "$ENV"; rm -f "$tmp"
}
has() { grep -q "^$1=." "$ENV"; }
state() { has "$1" && echo "saved" || echo "not saved yet"; }

echo "PR agent tokens. Leave any answer empty to keep what's there."
echo
read -rsp "GitHub fine-grained token 'pr-agent' ($(state GH_TOKEN)): " GT; echo
read -rp  "Cloudflare Access service token 'pr-agent', Client ID ($(state PR_AGENT_ACCESS_ID)): " CID
read -rsp "Same token's Client Secret ($(state PR_AGENT_ACCESS_SECRET)): " CS; echo
if grep -q '^CLAUDE_CODE_OAUTH_TOKEN=.' /etc/dev-agents.env 2>/dev/null; then
  CLAUDE_NOTE="empty uses the dev-agents Max plan token"
else
  CLAUDE_NOTE="from 'claude setup-token'"
fi
read -rsp "Claude token ($CLAUDE_NOTE; $(state CLAUDE_CODE_OAUTH_TOKEN)): " CT; echo

[ -n "$GT" ] && save GH_TOKEN "$GT"
[ -n "$CID" ] && save PR_AGENT_ACCESS_ID "$CID"
[ -n "$CS" ] && save PR_AGENT_ACCESS_SECRET "$CS"
[ -n "$CT" ] && save CLAUDE_CODE_OAUTH_TOKEN "$CT"
grep -q '^PR_AGENT_MODEL=' "$ENV" || save PR_AGENT_MODEL claude-opus-5-6
chmod 600 "$ENV"; chown root:root "$ENV"
echo "Saved."
echo

ok=1
if has GH_TOKEN; then
  token=$(grep '^GH_TOKEN=' "$ENV" | cut -d= -f2-)
  code=$(curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $token" https://api.github.com/repos/megulo25/askafri)
  unset token
  [ "$code" = 200 ] && echo "GitHub token: works (it can see Ask Afri)." || { echo "GitHub token: GitHub answered $code. Check it covers the client repos."; ok=0; }
else
  echo "GitHub token: not saved yet."; ok=0
fi
if has PR_AGENT_ACCESS_ID && has PR_AGENT_ACCESS_SECRET; then
  echo "Site token: checking the queue on meguloabebe.com (read only)..."
  if /srv/pr-agent/app/pr-agent-run.sh --queue | tail -n 3; then :; else
    echo "The site didn't answer yet. That's expected until the admin side is released and the token is allowed on it."; ok=0
  fi
else
  echo "Site token: not saved yet."; ok=0
fi
has CLAUDE_CODE_OAUTH_TOKEN || grep -q '^CLAUDE_CODE_OAUTH_TOKEN=.' /etc/dev-agents.env 2>/dev/null \
  && echo "Claude: token saved." || { echo "Claude: no token yet."; ok=0; }
echo
if [ "$ok" = 1 ]; then
  if systemctl is-enabled --quiet pr-agent.timer 2>/dev/null; then
    echo "All set. The daily run is on (about 10:00). One run now: sudo /srv/pr-agent/app/pr-agent-run.sh"
  else
    echo "All set. The daily run is off: sudo systemctl enable --now pr-agent.timer. One run now: sudo /srv/pr-agent/app/pr-agent-run.sh"
  fi
else
  echo "Not everything is in place yet; the agent stays off. Run this again once you have the rest."
fi
