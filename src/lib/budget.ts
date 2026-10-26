// A customer's budget, in naira: reading what they type, showing it back,
// filtering by it, and carrying it in the address so a search can be shared.
// Pure, so the catalogue, the chat and the tests all use the same rules.

const MIN = 1_000
const MAX = 100_000_000_000 // ₦100b: anything beyond is a slip, not a budget
const UNIT: Record<string, number> = {
  k: 1e3, thousand: 1e3,
  m: 1e6, mil: 1e6, million: 1e6,
  b: 1e9, bn: 1e9, billion: 1e9,
}

// "250k", "₦5m", "1.5 billion", "250,000" → a number of naira, or null.
export function parseAmount(input: unknown): number | null {
  if (typeof input === 'number') return Number.isFinite(input) && input >= MIN && input <= MAX ? input : null
  if (typeof input !== 'string') return null
  let t = input.toLowerCase().trim()
  if (!t || /[$€£]|usd|dollar/.test(t)) return null
  t = t.replace(/₦|ngn|naira/g, '').replace(/^n(?=\d)/, '').trim()
  const m = /^(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?\s*(thousand|million|billion|mil|bn|k|m|b)?$/.exec(t)
  if (!m) return null
  const n = Number((m[1] + (m[2] ?? '')).replace(/,/g, ''))
  const value = n * (m[3] ? UNIT[m[3]] : 1)
  return Number.isFinite(value) && value >= MIN && value <= MAX ? Math.round(value) : null
}

const trim = (n: number) => String(Number(n.toFixed(2)))

// 250000 → "₦250k", 1500000 → "₦1.5m", 255500 → "₦255,500".
export function formatNaira(n: number): string {
  if (n >= 1e9 && n % 1e7 === 0) return `₦${trim(n / 1e9)}b`
  if (n >= 1e6 && n % 1e4 === 0 && n < 1e9) return `₦${trim(n / 1e6)}m`
  if (n >= 1e3 && n % 1e3 === 0 && n < 1e6) return `₦${n / 1e3}k`
  return `₦${Math.round(n).toLocaleString('en-NG')}`
}

export type Budget = { min?: number; max?: number }

// Does a price fit? No budget fits everything. A price with no figure ("price
// on request") cannot be compared, so it is hidden while a budget is set.
export function inBudget(price: number | null | undefined, min?: number, max?: number): boolean {
  if (min === undefined && max === undefined) return true
  if (price === null || price === undefined) return false
  let lo = min, hi = max
  if (lo !== undefined && hi !== undefined && lo > hi) [lo, hi] = [hi, lo]
  return (lo === undefined || price >= lo) && (hi === undefined || price <= hi)
}

export const CATALOG_PRESETS: { label: string; amount: number }[] = [250_000, 1_000_000, 5_000_000, 25_000_000, 100_000_000, 500_000_000, 1_000_000_000].map((amount) => ({
  label: `Up to ${formatNaira(amount)}`,
  amount,
}))

export function budgetToSearch(b: Budget): string {
  const p: string[] = []
  if (b.min !== undefined) p.push(`min=${Math.round(b.min)}`)
  if (b.max !== undefined) p.push(`max=${Math.round(b.max)}`)
  return p.join('&')
}

export function budgetFromSearch(search: string | undefined): Budget {
  if (typeof search !== 'string') return {}
  let params: URLSearchParams
  try {
    params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  } catch {
    return {}
  }
  const read = (k: string) => {
    const v = params.get(k)
    if (!v || !/^\d{1,12}$/.test(v)) return undefined
    const n = Number(v)
    return n >= 1 && n <= MAX ? n : undefined
  }
  let min = read('min'), max = read('max')
  if (min !== undefined && max !== undefined && min > max) [min, max] = [max, min]
  const out: Budget = {}
  if (min !== undefined) out.min = min
  if (max !== undefined) out.max = max
  return out
}
