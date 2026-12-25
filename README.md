# Megulo Abebe — Portfolio Website

**Live site:** https://meguloabebe.com

Deployed to GitHub Pages automatically on every push to `main` (see [DEPLOYMENT.md](DEPLOYMENT.md)).

This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Client reports (report button)

Client apps and sites have an owner-only report button (problem, feature idea or change, with an optional screen recording capped at 60 seconds; see the separate client-reporter project). They send reports and recordings to `https://meguloabebe.com/api/reporter/v1/...`, which the Worker (`worker/reporter.ts`) passes on to the reporter server on Megulo's own machine, through its Cloudflare Tunnel (`https://reporter.meguloabebe.com`). Recordings are stored on that server, one folder per client. If the server is off, the button says the inbox is offline and keeps the report so the owner can send it again.

Reports land in the admin's **Reports** tab (`/admin/#reports`); recordings play through `/api/admin/reports/<id>/recording`, behind the same Access sign-in. Before switching it on: update the site's privacy policy (`src/app/(routes)/privacy/page.tsx`) to cover screen and voice recordings, device details and IP addresses, storage on Megulo's own server and how long reports are kept (the server deletes each report with its recording after 180 days), name Cloudflare as the service the reports pass through, and say that recordings may show clients' own customers' details; then email active clients about the change. The per-address rate limits on `/api/reporter` (`ratelimits` in `wrangler.jsonc`: 20 calls and 4 uploads a minute, counted per /64 network for IPv6) ship with this code; recording uploads also share one ceiling of 20 a minute from everyone; the reporter server adds its own daily and size limits per client, checks the upload token before reading a recording, and keeps no sender IP address (the Worker doesn't pass it on). To switch it on, set the `REPORTER_API_URL` var in `wrangler.jsonc` and two secrets from `/etc/client-reporter/env` on the server: `REPORTER_ADMIN_KEY` (its `ADMIN_KEY`) and `REPORTER_PROXY_SECRET` (its `PROXY_SECRET`). The server refuses any request without that proxy secret.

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
