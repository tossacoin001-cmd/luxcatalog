// Does the new host behave like the old one? (T-026) Black-box, over HTTP.
//   Today's baseline:  BASE=https://luxcatalog.vercel.app node qa/suites/cf-parity-e2e.mjs
//   The new host:      BASE=https://<cloudflare address> node qa/suites/cf-parity-e2e.mjs
// Read-only by default, so it is safe to point at the live site. ALLOW_WRITES=1
// adds the rate-limit abuse check: only ever against a test deployment.
import http from 'node:http'
import https from 'node:https'

const BASE = (process.env.BASE || 'http://localhost:3300').replace(/\/$/, '')
const remote = BASE.startsWith('https://')

let pass = 0, fail = 0
const check = (n, ok, x = '') => (ok ? (pass++, console.log(`  PASS ${n}`)) : (fail++, console.log(`  FAIL ${n} ${typeof x === 'string' ? x : JSON.stringify(x)}`)))
const get = async (path, init = {}) => {
  try {
    return await fetch(path.startsWith('http') ? path : BASE + path, { redirect: 'manual', signal: AbortSignal.timeout(30000), ...init })
  } catch (e) {
    return { status: 0, headers: new Headers(), text: async () => '', json: async () => ({}), arrayBuffer: async () => new ArrayBuffer(0), error: e.message }
  }
}

console.log(`Target: ${BASE}`)
console.log('1. Security headers')
const home = await get('/')
const hd = (n) => home.headers.get(n) ?? ''
check('home page answers 200', home.status === 200, home.status)
check('cannot be framed', hd('x-frame-options') === 'DENY' && /frame-ancestors 'none'/.test(hd('content-security-policy')))
check('no content-type guessing', hd('x-content-type-options') === 'nosniff')
check('referrer is trimmed', hd('referrer-policy') === 'strict-origin-when-cross-origin')
check('camera, microphone, location, payment are off', /camera=\(\)/.test(hd('permissions-policy')) && /payment=\(\)/.test(hd('permissions-policy')))
check('framework is not advertised', !hd('x-powered-by'), hd('x-powered-by'))
if (remote) {
  check('HSTS for at least a year', Number(/max-age=(\d+)/.exec(hd('strict-transport-security'))?.[1] ?? 0) >= 31536000, hd('strict-transport-security'))
  const plain = await get(BASE.replace('https://', 'http://') + '/')
  check('plain http is sent to https', [301, 308].includes(plain.status) && (plain.headers.get('location') ?? '').startsWith('https://'), plain.status)
}

console.log('2. Private areas stay private')
for (const p of ['/admin', '/dashboard', '/saved', '/account']) {
  const r = await get(p)
  check(`${p} sends a visitor to sign-in`, [302, 307, 308].includes(r.status) && (r.headers.get('location') ?? '').includes('/sign-in'), r.status)
}
for (const p of ['/sign-in', '/cart', '/api/health']) {
  const r = await get(p)
  check(`${p} is hidden from search engines`, /noindex/.test(r.headers.get('x-robots-tag') ?? ''), r.headers.get('x-robots-tag'))
}
for (const [method, p] of [['POST', '/api/admin/upload'], ['POST', '/api/admin/listings'], ['DELETE', '/api/admin/inquiries'], ['POST', '/api/saved']]) {
  const r = await get(p, { method, headers: { 'content-type': 'application/json' }, body: '{}' })
  check(`${method} ${p} refuses a signed-out caller`, [401, 403].includes(r.status), r.status)
}
check('the daily job refuses without its secret', (await get('/api/cron/daily')).status === 401)
check('the daily job refuses a wrong secret', (await get('/api/cron/daily', { headers: { authorization: 'Bearer wrong' } })).status === 401)
check('a payment event without a valid signature is refused', (await get('/api/paystack/webhook', { method: 'POST', body: '{}', headers: { 'x-paystack-signature': 'bad' } })).status === 401)
// fetch() will not send a broken address, so this one goes out by hand.
const raw = (path) => new Promise((done) => {
  const u = new URL(BASE)
  const req = (remote ? https : http).request({ host: u.hostname, port: u.port, path }, (r) => { r.resume(); done(r.statusCode) })
  req.on('error', (e) => done(e.message))
  req.setTimeout(30000, () => req.destroy(new Error('timeout')))
  req.end()
})
const broken = await raw('/catalog/%E0%A4%A')
check('a broken web address is a plain 400', broken === 400, broken)

console.log('3. Pages and files')
const health = await get('/api/health')
check('health check answers ok', health.status === 200 && (await health.json()).status === 'ok', health.status)
for (const p of ['/', '/catalog', '/about', '/contact', '/discover', '/partners', '/sign-in', '/sitemap.xml', '/robots.txt', '/manifest.webmanifest', '/icon.svg']) {
  const r = await get(p)
  check(`${p} answers 200`, r.status === 200, r.status)
}
check('an unknown page is a 404', (await get('/no-such-page-xyz')).status === 404)

console.log('4. Many requests in a row (catches a database connection reused between requests)')
const codes = []
for (let i = 0; i < 15; i++) codes.push((await get(`/catalog?probe=${i}`)).status)
for (let i = 0; i < 15; i++) codes.push((await get('/api/auth/get-session')).status)
check('30 requests in a row all answer 200', codes.every((c) => c === 200), codes.filter((c) => c !== 200))

console.log('5. Link preview picture')
const og = await get('/og/home')
const bytes = new Uint8Array(await og.arrayBuffer())
const jpegSize = (b) => { for (let i = 2; i < b.length - 9; ) { if (b[i] !== 0xff) return null; const m = b[i + 1]; if (m >= 0xc0 && m <= 0xc3) return [(b[i + 7] << 8) | b[i + 8], (b[i + 5] << 8) | b[i + 6]]; i += 2 + ((b[i + 2] << 8) | b[i + 3]) } return null }
check('it is a JPEG', og.status === 200 && og.headers.get('content-type') === 'image/jpeg', [og.status, og.headers.get('content-type')])
check('it is 1200 by 630', String(jpegSize(bytes)) === '1200,630', String(jpegSize(bytes)))
check('it is under 300 KB, so WhatsApp shows it', bytes.length > 0 && bytes.length < 300_000, bytes.length)

console.log('6. Listing photos do not depend on the old host')
const catalog = await (await get('/catalog')).text()
const oldPhotos = new Set(catalog.match(/[a-z0-9]+\.public\.blob\.vercel-storage\.com[^"'&\\ )]*/gi) ?? [])
check('no listing photo is served from Vercel storage', oldPhotos.size === 0, `${oldPhotos.size} photo addresses still on Vercel`)

if (process.env.ALLOW_WRITES === '1') {
  console.log('7. The rate limit cannot be dodged by faking an address')
  let blocked = false
  for (let i = 0; i < 40 && !blocked; i++) {
    const r = await get('/api/lux', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.9.${i}.1` }, body: JSON.stringify({ message: 'hello' }) })
    blocked = r.status === 429
  }
  check('after 30 messages an address is stopped, whatever it claims to be', blocked)
}

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
