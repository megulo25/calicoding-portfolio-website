/**
 * The M/A monogram: two peaks make the M, and the accent crossbar turns the
 * second peak into an A. The letters use currentColor and the bar uses the
 * accent, so it follows light and dark mode. Matches public/brand/*.svg.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="10 14 44 36" aria-hidden="true" focusable="false" className={className}>
      <path d="M35.4 33 H46.6" fill="none" stroke="var(--accent)" strokeWidth="4.5" />
      <path
        d="M14 46 L23 18 L32 46 L41 18 L50 46"
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
