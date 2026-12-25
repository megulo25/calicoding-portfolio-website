# Megulo Abebe — Portfolio Website

**Live site:** https://meguloabebe.com

Deployed to GitHub Pages automatically on every push to `main` (see [DEPLOYMENT.md](DEPLOYMENT.md)).

This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Client reports (report button)

Client apps and sites have an owner-only report button (problem, feature idea or change, with an optional screen recording capped at 60 seconds; see the separate client-reporter project). They send reports and recordings to `https://meguloabebe.com/api/reporter/v1/...`, which the Worker (`worker/reporter.ts`) passes on to the reporter server on Megulo's own machine, through its Cloudflare Tunnel (`https://reporter.meguloabebe.com`). Recordings are stored on that server, one folder per client. If the server is off, the button says the inbox is offline and keeps the report so the owner can send it again.

Reports land in the admin's **Reports** tab (`/admin/#reports`); recordings play through `/api/admin/reports/<id>/recording`, behind the same Access sign-in. What ships with this code: per-address rate limits on `/api/reporter` (`ratelimits` in `wrangler.jsonc`: 20 calls and 4 uploads a minute, counted per /64 network for IPv6), one shared ceiling of 20 uploads a minute from everyone (counted only after an upload passes its size, type and link checks, including the link's 15-minute expiry), and no sender IP address passed to the server.

**Before switching it on**, in this order:
1. On the installed reporter server (megulo25/client-reporter, `server/`), confirm what its code says: it checks the upload token's signature and expiry before reading a recording, a token works once (a second upload gets 409), it keeps no sender IP address (since `d188436`) and doesn't read Cloudflare's own IP headers for storage, it works without `x-reporter-client-ip`, and its 180-day cleanup deletes each report together with its recording.
2. Decide whether this Worker's request logs (`observability` in `wrangler.jsonc`) may keep senders' IP addresses and upload links for their retention period; turn invocation logs off or cover them in the policy.
3. Update the site's privacy policy (`src/app/(routes)/privacy/page.tsx`): screen and voice recordings, device details, storage on Megulo's own server, how long reports are kept, Cloudflare as the service reports pass through, the email provider that sends report alerts (if alerts are on) and how long it keeps them, and that recordings may show clients' own customers' details.
4. Email active clients about the change, then publish the policy.

To switch it on, set the `REPORTER_API_URL` var in `wrangler.jsonc` and two secrets from `/etc/client-reporter/env` on the server: `REPORTER_ADMIN_KEY` (its `ADMIN_KEY`) and `REPORTER_PROXY_SECRET` (its `PROXY_SECRET`). The server refuses any request without that proxy secret.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
