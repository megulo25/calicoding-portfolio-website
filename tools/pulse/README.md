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
   `pulse-cli`. Copy the Client ID and Client Secret it shows (the secret is
   shown once).
2. **Save it on the Mac.**
   ```sh
   mkdir -p ~/.config/pulse
   printf '{ "clientId": "%s", "clientSecret": "%s" }\n' 'CLIENT_ID' 'CLIENT_SECRET' > ~/.config/pulse/token.json
   chmod 600 ~/.config/pulse/token.json
   ```
3. **Let the token through Access.** Open the Access application
   "meguloabebe.com admin (live domain)" and add a policy: action **Service
   Auth**, include **Service Token** `pulse-cli`. Keep the existing policy that
   allows your email.
4. **Tell the Worker which token it is.** In `wrangler.jsonc`, set
   `PULSE_TOKEN_ID` to the Client ID (not the secret), commit and push. Until
   this is set the command is switched off.
5. **Swap the command, keeping the same path.** So every agent's instructions
   keep working:
   ```sh
   cp ~/Projects/pulse/bin/pulse.js ~/Projects/pulse/bin/pulse.local.js
   cp tools/pulse/pulse.mjs ~/Projects/pulse/bin/pulse.js
   ```
6. **Move the board over, once.**
   ```sh
   node ~/Projects/pulse/bin/pulse.js import ~/Projects/pulse/data/pulse.json
   node ~/Projects/pulse/bin/pulse.js list
   ```
   The import refuses to overwrite a board that already has projects unless you
   add `--replace`. Then stop the local Pulse server; its files stay where they
   are as a backup.

## Settings

- `PULSE_URL`: defaults to `https://meguloabebe.com`.
- `PULSE_ACCESS_CLIENT_ID` and `PULSE_ACCESS_CLIENT_SECRET`: use instead of the
  token file.
- `PULSE_AGENT`: the name shown on the board, as before.

If the admin can't be reached, the command fails with exit code 1 and nothing
is saved, so an agent knows to try again.
