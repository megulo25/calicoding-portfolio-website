# The `pulse` command

Agents keep the Pulse board (meguloabebe.com/admin, Pulse tab) up to date with
this command. It works like the old local one: same commands, same output, same
exit codes. Run `pulse help` for the list.

It sends each command to the admin, signed with a Cloudflare Access service
token. The token's secret stays on the Mac in `~/.config/pulse/token.json`; the
site never sees it, and the token can only reach the Pulse routes.

## One-time setup

1. **Make a service token.** In Cloudflare Zero Trust: Access, then Service
   credentials, then Service Tokens, then Create Service Token. Name it
   `pulse-cli`. Keep the page open: the Client Secret is shown once.
2. **Run the setup script** from this repo on the Mac:
   ```sh
   node tools/pulse/setup.mjs
   ```
   It asks before each change, and is safe to run again. It installs the
   command at `~/.config/pulse/pulse.mjs`, saves the token in
   `~/.config/pulse/token.json` (readable only by you; the secret is typed
   hidden), points the old `~/Projects/pulse/bin/pulse.js` at the site too
   (keeping `pulse.local.js`), and changes the `PULSE=` line in the Pulse
   section of `~/.claude/CLAUDE.md` (keeping a dated backup). Last, it checks
   the connection.
3. **Switch on the site side.** This needs only the Client ID, never the
   secret: add a policy to the Access application "meguloabebe.com admin (live
   domain)" with action **Service Auth** and include **Service Token**
   `pulse-cli` (keep the policy that allows your email), and set
   `PULSE_TOKEN_ID` in `wrangler.jsonc` to the Client ID, then push.
4. **Check again.** Run the setup script once more; step 5 should say
   Connected.
5. **Bring the board over, once.** Upload `~/Projects/pulse/data/pulse.json`
   on the Pulse tab (it offers to leave out anything that looks like a key),
   or run `node ~/.config/pulse/pulse.mjs import ~/Projects/pulse/data/pulse.json`.
   Then stop the old local Pulse server; its files stay as a backup.

## Settings

- `PULSE_URL`: defaults to `https://meguloabebe.com`.
- `PULSE_ACCESS_CLIENT_ID` and `PULSE_ACCESS_CLIENT_SECRET`: use instead of the
  token file.
- `PULSE_AGENT`: the name shown on the board, as before.

If the admin can't be reached, the command fails with exit code 1 and nothing
is saved, so an agent knows to try again.
