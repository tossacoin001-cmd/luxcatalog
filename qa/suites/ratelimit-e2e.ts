// The site's own abuse limits and the visitor address they count against (T-027).
// Needs qa/db.sh and qa/serve.sh. Uses the local test database only.
import pg from 'pg'

const BASE = process.env.BASE ?? 'http://localhost:3300'
const DB = process.env.TEST_DB_URL ?? 'postgres://postgres:postgres@localhost:55432/template1?sslmode=disable'
process.env.DATABASE_URL = DB
process.env.DATABASE_POOL_MAX = '1'

let pass = 0, fail = 0
const check = (n: string, ok: boolean, x: unknown = '') => (ok ? (pass++, console.log(`  PASS ${n}`)) : (fail++, console.log(`  FAIL ${n} ${typeof x === 'string' ? x : JSON.stringify(x)}`)))

async function main() {
  const { clientIp, rateLimit } = await import('../../src/lib/protect')
  const { prisma } = await import('../../src/lib/prisma')
  const db = new pg.Client({ connectionString: DB })
  await db.connect()
  const stamp = Date.now()
  const ip = (o: Record<string, string>) => clientIp(new Headers(o))

  console.log('1. The visitor address')
  check('is the one the platform sets', ip({ 'x-forwarded-for': '41.58.1.1' }) === '41.58.1.1')
  check('IPv6 works', ip({ 'x-forwarded-for': '2c0f:f5c0::1' }) === '2c0f:f5c0::1')
  check('falls back to x-real-ip', ip({ 'x-real-ip': '41.58.1.2' }) === '41.58.1.2')
  check('text that is not an address is not stored or counted as one', ip({ 'x-forwarded-for': '<script>' }) === 'local', ip({ 'x-forwarded-for': '<script>' }))
  check('a very long value is not accepted', ip({ 'x-forwarded-for': 'a'.repeat(5000) }) === 'local')
  check('with no address it says "local"', ip({}) === 'local')

  console.log('2. The limit holds when requests arrive at the same moment')
  const burst = await Promise.all(Array.from({ length: 30 }, () => rateLimit(`burst:${stamp}`, 5, 3_600_000).catch(() => 'error')))
  check('30 at once with a limit of 5: exactly 5 get through', burst.filter((r) => r === true).length === 5 && !burst.includes('error'), { allowed: burst.filter((r) => r === true).length, errors: burst.filter((r) => r === 'error').length })

  console.log('3. An hourly limit lasts the hour, even while people are signing in')
  const key = `hour:${stamp}`
  check('first use is allowed', await rateLimit(key, 1, 3_600_000))
  check('second use is stopped', !(await rateLimit(key, 1, 3_600_000)))
  // Six minutes pass (move the stored time back), then ordinary sign-in traffic
  // runs, which is when the auth library clears out old rows.
  await db.query('update "RateLimit" set "lastRequest" = "lastRequest" - 360000 where key = $1', [`lux:${key}`])
  const who = { 'x-forwarded-for': '10.77.0.1' }
  await fetch(`${BASE}/api/auth/get-session`, { headers: who })
  await db.query(`update "RateLimit" set "lastRequest" = "lastRequest" - 120000 where key like '10.77.0.1|%'`)
  await fetch(`${BASE}/api/auth/get-session`, { headers: who })
  await new Promise((r) => setTimeout(r, 1500))
  check('six minutes later it is still stopped', !(await rateLimit(key, 1, 3_600_000)))

  console.log('4. And it does end')
  await db.query('update "RateLimit" set "lastRequest" = "lastRequest" - 3600000 where key = $1', [`lux:${key}`])
  check('after the hour it is allowed again', await rateLimit(key, 1, 3_600_000))
  check('and counts again from the start', !(await rateLimit(key, 1, 3_600_000)))

  await db.query(`delete from "RateLimit" where key like 'lux:burst:%' or key like 'lux:hour:%'`)
  await db.end()
  await prisma.$disconnect()
  console.log(`\n${pass} passed, ${fail} failed`)
  process.exit(fail ? 1 : 0)
}
main()
