'use client'

import { useId, useState } from 'react'
import { CATALOG_PRESETS, formatNaira, parseAmount, type Budget } from '@/lib/budget'

const sans = { fontFamily: 'var(--font-inter)' }
const field = { background: '#fbf9f4', border: '1px solid #d6cfbf', color: '#14130f', ...sans }

// "250000" -> "250k", for the boxes after a budget is applied.
const compact = (n?: number) => (n === undefined ? '' : formatNaira(n).slice(1).replace(/,/g, ''))

// A customer's budget on a browsing page: From and To boxes that understand
// "500k" and "2b", quick "Up to" amounts, and a way to clear it. The parent
// owns the applied budget (and filters with it); this owns what is being typed.
export default function BudgetFilter({
  budget,
  onChange,
  hiddenNoPrice = 0,
}: {
  budget: Budget
  onChange: (b: Budget) => void
  hiddenNoPrice?: number
}) {
  const uid = useId()
  const [min, setMin] = useState(compact(budget.min))
  const [max, setMax] = useState(compact(budget.max))
  const [error, setError] = useState<string | null>(null)
  const active = budget.min !== undefined || budget.max !== undefined

  // The boxes follow the applied budget (a link, a clear, a quick amount).
  // Adjusted during render, not in an effect, so there is no extra pass.
  const appliedKey = `${budget.min ?? ''}|${budget.max ?? ''}`
  const [shownKey, setShownKey] = useState(appliedKey)
  if (shownKey !== appliedKey) {
    setShownKey(appliedKey)
    setMin(compact(budget.min))
    setMax(compact(budget.max))
    setError(null)
  }

  function apply(e?: React.FormEvent) {
    e?.preventDefault()
    const read = (text: string, which: string) => {
      if (!text.trim()) return { ok: true as const, value: undefined }
      const v = parseAmount(text)
      if (v !== null) return { ok: true as const, value: v }
      const dollars = /[$€£]|usd|dollar/i.test(text)
      return { ok: false as const, message: dollars ? 'We price in naira. Please enter the amount in ₦, for example 500k or 2b.' : `That ${which} amount does not look right. Use digits with k, m or b, for example 500k or 2b.` }
    }
    const a = read(min, 'From'), b = read(max, 'To')
    if (!a.ok) return setError(a.message)
    if (!b.ok) return setError(b.message)
    setError(null)
    let lo = a.value, hi = b.value
    if (lo !== undefined && hi !== undefined && lo > hi) [lo, hi] = [hi, lo]
    const next: Budget = {}
    if (lo !== undefined) next.min = lo
    if (hi !== undefined) next.max = hi
    onChange(next)
  }

  return (
    <div data-budget className="mb-8">
      <p className="text-[11px] tracking-[0.2em] uppercase mb-4" style={{ color: '#7a5c24', ...sans }}>
        Budget (₦)
      </p>
      <form onSubmit={apply} className="space-y-3" noValidate>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor={`${uid}-min`} className="block text-[11px] tracking-[0.12em] uppercase mb-1" style={{ color: '#5e584c', ...sans }}>
              From
            </label>
            <input id={`${uid}-min`} data-budget-min value={min} onChange={(e) => setMin(e.target.value)} inputMode="text" autoComplete="off" placeholder="any" className="w-full h-11 px-3 text-base" style={field} />
          </div>
          <div>
            <label htmlFor={`${uid}-max`} className="block text-[11px] tracking-[0.12em] uppercase mb-1" style={{ color: '#5e584c', ...sans }}>
              To
            </label>
            <input id={`${uid}-max`} data-budget-max value={max} onChange={(e) => setMax(e.target.value)} inputMode="text" autoComplete="off" placeholder="any" className="w-full h-11 px-3 text-base" style={field} />
          </div>
        </div>
        <button type="submit" data-budget-apply className="w-full min-h-11 text-xs tracking-[0.16em] uppercase" style={{ background: '#14130f', color: '#f4f0e8', ...sans }}>
          Apply budget
        </button>
        {error && (
          <p data-budget-error role="alert" className="text-xs leading-snug" style={{ color: '#8a3b2e', ...sans }}>
            {error}
          </p>
        )}
      </form>

      <div className="flex flex-wrap gap-2 mt-3" role="group" aria-label="Quick budgets">
        {CATALOG_PRESETS.map((p) => (
          <button
            key={p.amount}
            type="button"
            data-budget-chip
            aria-pressed={budget.max === p.amount && budget.min === undefined}
            onClick={() => onChange({ max: p.amount })}
            className="min-h-11 px-3 text-xs transition-colors"
            style={{
              border: `1px solid ${budget.max === p.amount && budget.min === undefined ? '#14130f' : '#d6cfbf'}`,
              background: budget.max === p.amount && budget.min === undefined ? '#14130f' : 'transparent',
              color: budget.max === p.amount && budget.min === undefined ? '#f4f0e8' : '#14130f',
              ...sans,
            }}
          >
            {p.label}
          </button>
        ))}
      </div>

      {active && (
        <div className="mt-3 space-y-1">
          <p data-budget-summary className="text-xs leading-snug" style={{ color: '#14130f', ...sans }}>
            Budget: {budget.min !== undefined && budget.max !== undefined ? `${formatNaira(budget.min)} to ${formatNaira(budget.max)}` : budget.max !== undefined ? `up to ${formatNaira(budget.max)}` : `from ${formatNaira(budget.min!)}`}
          </p>
          <button type="button" data-budget-clear onClick={() => onChange({})} className="min-h-11 text-xs tracking-wider underline" style={{ color: '#5e584c', ...sans }}>
            Clear budget
          </button>
          {hiddenNoPrice > 0 && (
            <p data-budget-note className="text-[11px] leading-snug" style={{ color: '#5e584c', ...sans }}>
              {hiddenNoPrice} listing{hiddenNoPrice === 1 ? '' : 's'} with price on request {hiddenNoPrice === 1 ? 'is' : 'are'} hidden while a budget is set.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
