# Pulse in the admin

Pulse is the board that shows where every client project stands. It used to be
a local app on Megulo's Mac (`~/Projects/pulse`); it now lives here.

- `store.ts`: the `PulseStore` Durable Object. One object holds the whole board
  as one JSON document (same shape as the local `data/pulse.json`), keeps the
  last 20 versions as backups, and never loses a project (a ledger puts back
  any project that goes missing).
- `lib/`: the local app's data layer, copied as-is (`constants`, `dates`, `ids`,
  `blockers`, `gaps`, `validate`, `work`), plus `commands.js`, a port of its
  `bin/pulse.js`. Two changes: `todayISO` uses America/Los_Angeles because the
  Worker runs in UTC, and `task-add --current-only` now works.
- Routes (worker/index.ts): `GET /api/admin/pulse`, `GET /api/admin/pulse/version`,
  `POST /api/admin/pulse/action` (from the admin page), and
  `POST /api/admin/pulse/cli` and `/import` (from the `pulse` command).
- The `pulse` command is `tools/pulse/pulse.mjs`; see `tools/pulse/README.md`.

Nothing here sends messages, deploys or publishes. Text that looks like a key,
token or password is refused (see `looksSecret` in worker/onboarding.ts).
