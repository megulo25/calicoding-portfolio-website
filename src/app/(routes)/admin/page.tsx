import type { Metadata } from "next"
import { AdminApp } from "@/components/admin/admin-app"

/**
 * /admin — owner-only. The static page holds no data: everything loads from
 * /api/admin/*, which the Worker serves only to the account Cloudflare Access
 * signs in. Kept out of the sitemap and search results.
 */
export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
}

export default function AdminPage() {
  return <AdminApp />
}
