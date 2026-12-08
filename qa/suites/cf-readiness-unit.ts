// Is the code ready to run on Cloudflare Workers? (T-026)
// Run: npx tsx qa/suites/cf-readiness-unit.ts
// Written before the move: it is meant to FAIL until the work is done.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

let pass = 0, fail = 0
const check = (n: string, ok: boolean, x: unknown = '') => (ok ? (pass++, console.log(`  PASS ${n}`)) : (fail++, console.log(`  FAIL ${n} ${typeof x === 'string' ? x : JSON.stringify(x)}`)))

const read = (p: string) => (existsSync(p) ? readFileSync(p, 'utf8') : '')
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []))
const src = walk('src').map((file) => ({ file: file.replaceAll('\\', '/'), text: read(file) }))
const using = (re: RegExp, except: string[] = []) => src.filter((f) => !except.includes(f.file) && re.test(f.text)).map((f) => f.file)

async function main() {
  process.env.DATABASE_URL ??= 'postgres://x:x@127.0.0.1:1/x'
  const { clientIp } = await import('../../src/lib/protect')
  const h = (o: Record<string, string>) => new Headers(o)
  const before = process.env.TRUSTED_IP_HEADER

  console.log('1. SECURITY: the visitor address cannot be faked')
  process.env.TRUSTED_IP_HEADER = 'cf-connecting-ip'
  // Cloudflare ADDS to x-forwarded-for, so its first entry is whatever the visitor typed.
  const faked = h({ 'x-forwarded-for': '6.6.6.6, 41.58.1.1', 'cf-connecting-ip': '41.58.1.1' })
  check('on Cloudflare the address comes from cf-connecting-ip, not a faked x-forwarded-for', clientIp(faked) === '41.58.1.1', clientIp(faked))
  const only = h({ 'x-forwarded-for': '6.6.6.6' })
  check('on Cloudflare, without that header, a visitor-sent address is not believed', clientIp(only) === 'local', clientIp(only))
  delete process.env.TRUSTED_IP_HEADER
  const spoof = h({ 'x-forwarded-for': '41.58.1.1', 'cf-connecting-ip': '6.6.6.6' })
  check('while still on Vercel, a visitor-sent cf-connecting-ip is ignored', clientIp(spoof) === '41.58.1.1', clientIp(spoof))
  check('with no address at all (local) it says "local"', clientIp(h({})) === 'local')
  if (before !== undefined) process.env.TRUSTED_IP_HEADER = before

  const direct = using(/get\(['"]x-forwarded-for['"]\)/, ['src/lib/protect.ts'])
  check('audit log and agreement signatures use the same trusted rule', direct.length === 0, direct.join(', '))
  const auth = read('src/lib/auth.ts')
  check('sign-in rate limits are told which address header to trust', /ipAddressHeaders/.test(auth))

  console.log('2. SECURITY: protections Vercel gave for free are now our own')
  const config = read('next.config.ts')
  check('HSTS is sent by our own headers', /Strict-Transport-Security/.test(config))
  check('local Cloudflare secrets (.dev.vars) are never committed', /\.dev\.vars/.test(read('.gitignore')))
  check('static files get long cache and nosniff (public/_headers)', /\/_next\/static\/\*/.test(read('public/_headers')) && /nosniff/i.test(read('public/_headers')))

  console.log('3. Things that cannot run on Workers')
  const sharp = using(/from ['"]sharp['"]/)
  check('no native image library (sharp) in the app', sharp.length === 0, sharp.join(', '))
  const blob = using(/@vercel\/blob/)
  check('no Vercel Blob storage in the app', blob.length === 0, blob.join(', '))
  const pkg = JSON.parse(read('package.json'))
  check('the Cloudflare adapter and wrangler are installed', !!pkg.devDependencies?.['@opennextjs/cloudflare'] || !!pkg.dependencies?.['@opennextjs/cloudflare'])
  check('the database client is not one global shared between requests', !/export const prisma = globalForPrisma\.prisma \?\? createPrismaClient\(\)/.test(read('src/lib/prisma.ts')))

  console.log('4. Cloudflare configuration')
  const wrangler = read('wrangler.jsonc')
  check('wrangler.jsonc exists with Node compatibility', /nodejs_compat/.test(wrangler))
  check('database goes through Hyperdrive', /"hyperdrive"/.test(wrangler))
  check('listing photos have an R2 bucket', /"binding":\s*"LISTING_PHOTOS"/.test(wrangler))
  check('partner documents have their own PRIVATE R2 bucket', /"binding":\s*"PARTNER_DOCS"/.test(wrangler))
  check('cached pages and revalidation are configured', /NEXT_INC_CACHE_R2_BUCKET/.test(wrangler) && /NEXT_TAG_CACHE_D1/.test(wrangler))
  check('no secret is written in wrangler.jsonc', !!wrangler && !/(sk_live|sk_test|postgres(ql)?:\/\/[^"]+:[^"]+@|SMTP_PASS"\s*:|BETTER_AUTH_SECRET"\s*:)/.test(wrangler))
  const schedule = (JSON.parse(read('vercel.json') || '{}').crons?.[0]?.schedule as string | undefined) ?? '0 6 * * *'
  check('the daily job runs at the same time as today', wrangler.includes(`"${schedule}"`), schedule)
  const worker = read('custom-worker.ts')
  check('the daily job is triggered with the secret', /scheduled/.test(worker) && /\/api\/cron\/daily/.test(worker) && /CRON_SECRET/.test(worker))

  console.log(`\n${pass} passed, ${fail} failed`)
  process.exit(fail ? 1 : 0)
}
main()
