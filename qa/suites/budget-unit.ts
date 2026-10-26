// A customer's budget: reading what they type, showing it back, filtering by it,
// and carrying it in the address so a search can be shared. Written before the
// build (2026-10-24). Run: npx tsx qa/suites/budget-unit.ts
import { parseAmount, formatNaira, inBudget, budgetFromSearch, budgetToSearch, CATALOG_PRESETS } from '../../src/lib/budget'

let pass = 0, fail = 0
const check = (n: string, ok: boolean, x: unknown = '') => (ok ? (pass++, console.log(`  PASS ${n}`)) : (fail++, console.log(`  FAIL ${n} ${typeof x === 'string' ? x : JSON.stringify(x)}`)))

console.log('1. Reading an amount the way people type it')
const P = parseAmount
check('plain digits and commas', P('250000') === 250_000 && P('250,000') === 250_000 && P('1,500,000') === 1_500_000)
check('the naira sign and the word naira are ignored', P('₦250,000') === 250_000 && P('N250000') === 250_000 && P('250,000 naira') === 250_000 && P('NGN 250000') === 250_000)
check('k, m and b mean thousand, million, billion', P('250k') === 250_000 && P('5m') === 5_000_000 && P('2b') === 2_000_000_000 && P('1.5m') === 1_500_000 && P('₦1.5b') === 1_500_000_000)
check('words work too', P('5 million') === 5_000_000 && P('1.5 billion') === 1_500_000_000 && P('250 thousand') === 250_000)
check('spaces and capitals do not matter', P('  5M  ') === 5_000_000 && P('2 B') === 2_000_000_000)
check('empty is "no amount" (null), not zero', P('') === null && P('   ') === null)
check('nonsense is refused', P('abc') === null && P('5x') === null && P('--') === null && P('1,2,3,') === null)
check('zero and negative are refused', P('0') === null && P('-5m') === null)
check('a dollar amount is refused (we price in naira)', P('$500') === null && P('500 usd') === null)
check('absurdly large amounts are refused, not trusted', P('99999999999999999999') === null && P('1000b') === null)
check('very small amounts (under ₦1,000) are refused as a slip', P('5') === null && P('999') === null && P('1000') === 1000)
check('non-text is refused', P(undefined as never) === null && P(null as never) === null && P(5_000_000 as never) === 5_000_000)

console.log('2. Showing it back')
const F = formatNaira
check('thousands', F(250_000) === '₦250k' && F(1_000) === '₦1k')
check('millions, with a decimal only when needed', F(5_000_000) === '₦5m' && F(1_500_000) === '₦1.5m' && F(25_000_000) === '₦25m')
check('billions', F(1_000_000_000) === '₦1b' && F(2_500_000_000) === '₦2.5b')
check('in-between amounts are written in full with commas', F(255_500) === '₦255,500' && F(1_234_567) === '₦1,234,567')

console.log('3. Filtering a price by a budget')
check('no budget keeps everything, including price on request', inBudget(500_000, undefined, undefined) && inBudget(null, undefined, undefined))
check('a maximum keeps what costs that or less', inBudget(500_000, undefined, 500_000) && inBudget(499_999, undefined, 500_000) && !inBudget(500_001, undefined, 500_000))
check('a minimum keeps what costs that or more', inBudget(500_000, 500_000, undefined) && !inBudget(499_999, 500_000, undefined))
check('a range keeps what is inside it, edges included', inBudget(1_000_000, 500_000, 2_000_000) && inBudget(500_000, 500_000, 2_000_000) && inBudget(2_000_000, 500_000, 2_000_000) && !inBudget(2_000_001, 500_000, 2_000_000))
check('price on request is hidden whenever a budget is set (it cannot be compared)', !inBudget(null, undefined, 1_000_000) && !inBudget(null, 1_000, undefined))
check('a backwards range (from above to) is read the right way round', inBudget(1_000_000, 2_000_000, 500_000))

console.log('4. Quick amounts for the catalogue')
check('there are 5 to 7 of them, rising', CATALOG_PRESETS.length >= 5 && CATALOG_PRESETS.length <= 7 && CATALOG_PRESETS.every((p, i) => i === 0 || p.amount > CATALOG_PRESETS[i - 1].amount))
check('each has a label that says "Up to" and the amount', CATALOG_PRESETS.every((p) => new RegExp(`^Up to ${F(p.amount).replace('₦', '₦')}$`).test(p.label)), CATALOG_PRESETS.map((p) => p.label))

console.log('5. In the address, so a search can be shared and survives a reload')
check('a range becomes ?min=…&max=…', budgetToSearch({ min: 500_000, max: 5_000_000 }) === 'min=500000&max=5000000')
check('only a maximum', budgetToSearch({ max: 2_000_000 }) === 'max=2000000')
check('no budget is an empty string', budgetToSearch({}) === '')
check('it reads back what it wrote', JSON.stringify(budgetFromSearch('?min=500000&max=5000000')) === '{"min":500000,"max":5000000}' && JSON.stringify(budgetFromSearch('max=2000000')) === '{"max":2000000}')
check('it keeps working beside other parameters', JSON.stringify(budgetFromSearch('?view=for_rent&max=25000000&x=1')) === '{"max":25000000}')
check('junk in the address is ignored, never trusted', JSON.stringify(budgetFromSearch('?min=abc&max=-5')) === '{}' && JSON.stringify(budgetFromSearch('?max=1e99')) === '{}' && JSON.stringify(budgetFromSearch('?max=<script>')) === '{}')
check('a backwards range in the address is put the right way round', JSON.stringify(budgetFromSearch('?min=5000000&max=500000')) === '{"min":500000,"max":5000000}')
check('empty and odd input does not crash', (() => { try { budgetFromSearch(''); budgetFromSearch(undefined as never); budgetFromSearch('%%%'); return true } catch { return false } })())

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
