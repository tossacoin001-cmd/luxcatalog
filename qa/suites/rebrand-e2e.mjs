// The ALLIO rebrand (T-029) on the real local build: pages, search data,
// icons, the old address, payments, emails and two-step codes.
// Written before the rebrand: it fails until the rebrand is built.
// Needs qa/db.sh and qa/serve.sh (app on :3300, emails in qa/mail).
import { createHmac } from 'node:crypto'
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import http from 'node:http'
import pg from 'pg'

const BASE = process.env.BASE ?? 'http://localhost:3300'
const OLD_HOST = 'luxcatalog.vercel.app'
const db = new pg.Client({ connectionString: process.env.TEST_DB_URL ?? 'postgres://postgres:postgres@localhost:55432/template1?sslmode=disable' })
await db.connect()
const q = (s, p) => db.query(s, p).then((r) => r.rows)
let pass = 0, fail = 0, notRun = 0
const check = (n, ok, x = '') => (ok ? (pass++, console.log(`  PASS ${n}`)) : (fail++, console.log(`  FAIL ${n} ${typeof x === 'string' ? x : JSON.stringify(x).slice(0, 300)}`)))
const skip = (n, why) => (notRun++, console.log(`  NOT RUN ${n} (${why})`))
const calm = () => q('delete from "RateLimit"')
const get = async (path) => { await calm(); const r = await fetch(BASE + path, { redirect: 'manual' }); const buf = Buffer.from(await r.arrayBuffer()); return { status: r.status, type: r.headers.get('content-type') ?? '', buf, text: buf.toString('utf8') } }
const head = (h) => h.slice(0, h.indexOf('</head>') + 7)
const titleOf = (h) => (head(h).match(/<title>([^<]*)<\/title>/) ?? [])[1]?.replaceAll('&amp;', '&') ?? ''
const metaProp = (h, k) => ((head(h).match(new RegExp(`<meta[^>]*property="${k}"[^>]*content="([^"]*)"`)) ?? [])[1] ?? null)
const ld = (h) => [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => { try { const j = JSON.parse(m[1]); return j['@graph'] ?? [j] } catch { return [] } })
// The old name as a person would read it: whole word, case-sensitive, so code
// names in the page scripts (LuxChat, lux-cart) do not count.
const stripFormerName = (h) => h.replace(/alternateName\\*"\s*:\s*\[[^\]]*\]/g, '')
const oldName = (h) => [...new Set((stripFormerName(h).match(/[^\s"'<>]{0,20}(?:\bLux\b|\bLUX\b(?!-)|LuxCatalog)[^"'<>]{0,25}|luxcatalog\.vercel\.app/g) ?? []).filter((s) => !/formerly Lux Catalog|"Lux Catalog"\]|Lux Test/.test(s)))]
// a raw request with any Host header (fetch will not send a custom Host)
const raw = (path, host, method = 'GET', body = '', headers = {}) => new Promise((res, rej) => {
  const u = new URL(BASE)
  const r = http.request({ host: u.hostname, port: u.port, path, method, headers: { host, ...headers, ...(body ? { 'content-length': Buffer.byteLength(body) } : {}) } }, (s) => { let d = ''; s.on('data', (c) => (d += c)); s.on('end', () => res({ status: s.statusCode, location: s.headers.location ?? null, body: d })) })
  r.on('error', rej); if (body) r.write(body); r.end()
})

// a listing whose own title does not contain "Lux" (test listings may)
const listingPath = [...(await get('/catalog')).text.matchAll(/href="(\/catalog\/[a-z-]+\/[a-z0-9-]+)"/g)].map((m) => m[1]).find((p) => !/lux/.test(p))

console.log('1. Pages say ALLIO and never the old name')
const pages = ['/', '/catalog', '/partners', '/sign-in', '/sign-up', '/terms', '/privacy', '/no-such-page-' + Date.now(), ...(listingPath ? [listingPath] : [])]
for (const p of pages) {
  const r = await get(p)
  const left = oldName(r.text)
  check(`${p}: the old name appears nowhere in the page`, left.length === 0, left.slice(0, 6))
  if (r.status === 200) check(`${p}: the tab title carries ALLIO`, /ALLIO/.test(titleOf(r.text)), titleOf(r.text))
}
const home = await get('/')
check('home: the title starts "ALLIO |" and says Lagos', titleOf(home.text).startsWith('ALLIO |') && /Lagos/.test(titleOf(home.text)), titleOf(home.text))
check('home: link previews name the site ALLIO (og:site_name)', metaProp(home.text, 'og:site_name') === 'ALLIO', metaProp(home.text, 'og:site_name'))
check('home: the tagline is on the page', home.text.includes('All in one. Privately yours.'))
const org = ld(home.text).find((x) => x['@type'] === 'Organization')
check('home: Organization data is named ALLIO', org?.name === 'ALLIO', org?.name)
check('home: Organization data lists Lux Catalog as an alternate name', Array.isArray(org?.alternateName) && org.alternateName.includes('Lux Catalog'), org?.alternateName)
check('home: Organization slogan is the tagline', org?.slogan === 'All in one. Privately yours.')

console.log('2. Icons, app manifest and link preview')
const fx = (f) => readFileSync(`qa/fixtures/allio/${f}`)
for (const [path, f, type] of [['/favicon.ico', 'favicon.ico', 'icon'], ['/icon.svg', 'icon.svg', 'svg'], ['/apple-icon.png', 'apple-icon.png', 'png'], ['/icons/icon-192.png', 'icon-192.png', 'png'], ['/icons/icon-512.png', 'icon-512.png', 'png'], ['/icons/icon-maskable-512.png', 'icon-maskable-512.png', 'png']]) {
  const r = await get(path)
  check(`${path} is served (${r.status}, ${type}) and is the approved ALLIO file`, r.status === 200 && r.type.includes(type) && r.buf.equals(fx(f)), { status: r.status, type: r.type })
}
const man = await get('/manifest.webmanifest')
let mj = {}; try { mj = JSON.parse(man.text) } catch {}
check('manifest: the installed app is called ALLIO', mj.name === 'ALLIO' && mj.short_name === 'ALLIO', [mj.name, mj.short_name])
const ogHome = await get('/og/home')
const dim = (b) => (b[0] === 0x89 ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null)
check('home link preview is a picture under 300 KB', ogHome.status === 200 && /image\//.test(ogHome.type) && ogHome.buf.length < 300_000, { status: ogHome.status, bytes: ogHome.buf.length })
if (dim(ogHome.buf)) check('home link preview is 1200x630', dim(ogHome.buf).join('x') === '1200x630', dim(ogHome.buf))

console.log('3. The old address moves people to the new one')
for (const path of ['/', '/catalog/real-estate?budget=5000000', '/terms']) {
  const r = await raw(path, OLD_HOST)
  check(`${OLD_HOST}${path} answers 308 (permanent, keeps the method)`, r.status === 308, r.status)
  // The local server is itself on the site address, so Next shortens a same-site Location to its path; on the real domain it is absolute (brand-unit checks that).
  check(`${OLD_HOST}${path} goes to the same path on the site address`, r.location === new URL(path, BASE).href || r.location === path, r.location)
}
const here = await raw('/', new URL(BASE).host)
check('the site address itself is not redirected (no loop)', here.status === 200, here.status)
const hookOld = await raw('/api/paystack/webhook', OLD_HOST, 'POST', '{}', { 'content-type': 'application/json' })
check('a payment notice sent to the old address is handled there, not redirected (Paystack may not follow)', hookOld.status !== 308 && hookOld.status !== 307 && hookOld.status !== 301, hookOld.status)

console.log('4. Payments: new and old booking references are both confirmed')
const SK = process.env.PAYSTACK_SECRET_KEY
if (!SK?.startsWith('sk_test_')) {
  skip('payment notices for ALO- and LUX- references', 'no Paystack test key on this machine; pay-e2e covers the full flow where one exists')
} else {
  const hook = async (reference) => { await calm(); const body = JSON.stringify({ event: 'charge.success', data: { reference, status: 'success', amount: 100, currency: 'NGN' } }); const r = await fetch(BASE + '/api/paystack/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'x-paystack-signature': createHmac('sha512', SK).update(body).digest('hex') }, body }); return r.json().catch(() => ({})) }
  // A reference nobody holds reaches the booking code and comes back 'unknown';
  // a reference the webhook ignores comes back with no outcome at all.
  check('an ALO- reference reaches the booking payment code', (await hook('ALO-ZZZZZZ')).outcome === 'unknown')
  check('an old LUX- reference still reaches the booking payment code', (await hook('LUX-ZZZZZZ')).outcome === 'unknown')
}

console.log('5. Emails and two-step codes')
const stamp = Date.now(), email = `brand${stamp}@test.local`, pw = 'correct-horse-battery-9'
const jar = new Map()
const req = async (path, body) => { await calm(); const r = await fetch(BASE + path, { method: 'POST', redirect: 'manual', headers: { origin: BASE, 'content-type': 'application/json', cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') }, body: JSON.stringify(body) }); for (const c of r.headers.getSetCookie()) { const [p] = c.split(';'); const i = p.indexOf('='); jar.set(p.slice(0, i), p.slice(i + 1)) } let json = null; try { json = JSON.parse(await r.text()) } catch {} return { status: r.status, json } }
await req('/api/auth/sign-up/email', { name: 'Brand Check', email, password: pw })
const safe = email.replace(/[^a-z0-9]/gi, '_')
let mail = ''
for (let i = 0; i < 40 && !mail; i++) { const f = existsSync('qa/mail') ? readdirSync('qa/mail').filter((n) => n.endsWith(`-${safe}.html`)) : []; if (f.length) mail = readFileSync(`qa/mail/${f.sort().pop()}`, 'utf8'); else await new Promise((r) => setTimeout(r, 250)) }
check('the sign-up email arrives', mail.length > 0)
check('the sign-up email says ALLIO', /ALLIO/.test(mail))
check('the sign-up email never says Lux', oldName(mail).length === 0, oldName(mail).slice(0, 5))
const en = await req('/api/auth/two-factor/enable', { password: pw })
const uri = en.json?.totpURI ?? ''
check('an authenticator app will list the account under ALLIO', /^otpauth:\/\/totp\/ALLIO:/.test(decodeURIComponent(uri)) && new URL(uri).searchParams.get('issuer') === 'ALLIO', decodeURIComponent(uri).split('?')[0])

await db.end()
console.log(`${pass} passed, ${fail} failed${notRun ? `, ${notRun} not run` : ''}`)
process.exit(fail ? 1 : 0)
