"use client"

import Link from "next/link"
import { LogoMark } from "@/components/ui/logo-mark"
import { usePathname } from "next/navigation"
import { COMPANY } from "@/data/company"
import { PRICING_PUBLISHED } from "@/data/pricing"
import { ThemeToggle } from "@/components/ui/theme-toggle"
import type { NavItem } from "@/types"

const NAV_ITEMS: NavItem[] = [
  { label: "Work", href: "/work" },
  ...(PRICING_PUBLISHED ? [{ label: "Pricing", href: "/pricing" }] : []),
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
]

/**
 * Header — sticky, translucent bar. Four short links fit on every screen size,
 * so there is no hamburger menu to open.
 */
export function Header() {
  const pathname = usePathname()

  return (
    <header className="sticky top-0 z-[var(--z-nav)] border-b border-line bg-bg/80 backdrop-blur-md supports-[backdrop-filter]:bg-bg/70">
      <nav aria-label="Main navigation" className="shell flex h-14 items-center justify-between gap-2 sm:gap-4">
        <Link href="/" className="group flex items-center gap-2" aria-label={`${COMPANY.name} — home`}>
          <LogoMark className="h-5 w-auto shrink-0 sm:h-[1.375rem]" />
          <span className="whitespace-nowrap text-sm font-semibold max-[399px]:sr-only sm:text-[0.9375rem] tracking-tight">{COMPANY.name}</span>
          <span className="hidden text-sm text-ink-faint transition-colors group-hover:text-ink-muted lg:inline">
            {COMPANY.tagline}
          </span>
        </Link>

        <div className="flex items-center gap-0.5 sm:gap-2">
          <ul className="flex items-center gap-0 sm:gap-2">
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`)
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`rounded-full px-1.5 py-1.5 text-[0.8125rem] transition-colors sm:px-3 sm:text-sm ${
                      active ? "bg-surface-2 text-ink" : "text-ink-muted hover:text-ink"
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              )
            })}
          </ul>
          <ThemeToggle />
        </div>
      </nav>
    </header>
  )
}
