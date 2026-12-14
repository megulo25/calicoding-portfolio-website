import { CARE_PLANS, INCLUDED, type IncludedValue } from "@/data/pricing"

function Cell({ value }: { value: IncludedValue | undefined }) {
  if (value === undefined) {
    return (
      <>
        <span aria-hidden="true" className="text-ink-faint">
          —
        </span>
        <span className="sr-only">Not included</span>
      </>
    )
  }
  if (value === true) {
    return (
      <>
        <span aria-hidden="true" className="text-positive">
          ✓
        </span>
        <span className="sr-only">Included</span>
      </>
    )
  }
  return <span>{value}</span>
}

/** Full list of what each Care Plan includes, as a plan-by-plan table. */
export function PricingIncluded() {
  return (
    <div className="mt-8 overflow-x-auto rounded-[var(--radius-lg)] border border-line">
      <table className="w-full min-w-[44rem] text-left text-sm">
        <thead className="bg-surface text-ink-muted">
          <tr>
            <th scope="col" className="px-5 py-3 font-medium">
              <span className="sr-only">Feature</span>
            </th>
            {CARE_PLANS.map((plan) => (
              <th key={plan.id} scope="col" className="w-[13%] px-3 py-3 text-center font-medium text-ink">
                {plan.name}
              </th>
            ))}
          </tr>
        </thead>
        {INCLUDED.map((group) => (
          <tbody key={group.title}>
            <tr className="border-t border-line">
              <th scope="colgroup" colSpan={CARE_PLANS.length + 1} className="px-5 pb-2 pt-6 text-left">
                <span className="eyebrow">{group.title}</span>
              </th>
            </tr>
            {group.rows.map((row) => (
              <tr key={row.label} className="border-t border-line">
                <th scope="row" className="px-5 py-3 font-normal leading-relaxed">
                  <span className="font-medium">{row.label}</span>
                  {row.detail && <span className="block text-ink-muted">{row.detail}</span>}
                </th>
                {CARE_PLANS.map((plan) => (
                  <td key={plan.id} className="px-3 py-3 text-center">
                    <Cell value={row.plans[plan.id]} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  )
}
