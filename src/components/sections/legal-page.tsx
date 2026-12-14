import type { ReactNode } from "react"

export interface LegalSection {
  id: string
  title: string
  body: ReactNode
}

/**
 * Shared layout for /terms and /privacy: title and section index on the left,
 * a plain-language summary and numbered sections on the right.
 */
export function LegalPage({
  title,
  effectiveDate,
  summary,
  sections,
}: {
  title: string
  effectiveDate: string
  summary: ReactNode
  sections: readonly LegalSection[]
}) {
  return (
    <section className="shell pt-12 md:pt-20">
      <div className="grid gap-12 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <p className="enter eyebrow">Legal</p>
          <h1 className="enter mt-4 text-[clamp(2.25rem,5vw,3.5rem)]" style={{ ["--delay" as string]: "60ms" }}>
            {title}
          </h1>
          <p className="enter mt-4 text-ink-muted" style={{ ["--delay" as string]: "120ms" }}>
            Effective {effectiveDate}
          </p>
          <nav aria-label="On this page" className="mt-8 hidden lg:block">
            <ol className="space-y-2 text-sm text-ink-muted">
              {sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="hover:text-ink">
                    {s.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </div>

        <div className="max-w-2xl lg:col-span-8">
          <p className="text-lg leading-relaxed text-ink-muted">{summary}</p>
          {sections.map((s) => (
            <div key={s.id} id={s.id} className="mt-12 scroll-mt-24">
              <h2 className="text-2xl">{s.title}</h2>
              <div className="mt-4 space-y-4 leading-relaxed text-ink-muted [&_a]:text-ink [&_a]:underline [&_a]:underline-offset-4 [&_li]:ml-5 [&_li]:list-disc [&_strong]:font-semibold [&_strong]:text-ink [&_ul]:space-y-2">
                {s.body}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
