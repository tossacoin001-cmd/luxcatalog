// Better Auth through the real API on the local build (T-027): accounts,
// sessions, password reset, two-factor and the protections around them.
// Needs qa/db.sh and qa/serve.sh (emails land in qa/mail).
import { createHmac } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'

const BASE = process.env.BASE ?? 'http://localhost:3300'
const db = new pg.Client({ connectionString: process.env.TEST_DB_URL ?? 'postgres://postgres:postgres@localhost:55432/template1?sslmode=disable' })
await db.connect()
const q = (s, p) => db.query(s, p).then((r) => r.rows)
let pass = 0, fail = 0
const check = (n, ok, x = '') => (ok ? (pass++, console.log(`  PASS ${n}`)) : (fail++, console.log(`  FAIL ${n} ${typeof x === 'string' ? x : JSON.stringify(x).slice(0, 300)}`)))
const calm = () => q('delete from "RateLimit"')

class Browser {
  jar = new Map()
  async req(path, { method = 'GET', body, headers = {}, keepLimits = false } = {}) {
    if (!keepLimits) await calm()
    const h = { origin: BASE, cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join('; '), ...headers }
    if (body !== undefined) h['content-type'] = 'application/json'
    const res = await fetch(BASE + path, { method, redirect: 'manual', headers: h, body: body !== undefined ? JSON.stringify(body) : undefined })
    const cookies = res.headers.getSetCookie()
    for (const c of cookies) { const [p] = c.split(';'); const i = p.indexOf('='); const v = p.slice(i + 1); if (v) this.jar.set(p.slice(0, i), v); else this.jar.delete(p.slice(0, i)) }
    const text = await res.text()
    let json = null; try { json = JSON.parse(text) } catch {}
    return { status: res.status, json, cookies, location: res.headers.get('location') }
  }
  post(path, body, more) { return this.req(`/api/auth${path}`, { method: 'POST', body, ...more }) }
  async user() { return (await this.req('/api/auth/get-session')).json?.user ?? null }
}
function totp(secret) {
  const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = ''
  for (const ch of secret.replace(/=+$/, '').toUpperCase()) bits += alpha.indexOf(ch).toString(2).padStart(5, '0')
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)))
  const buf = Buffer.alloc(8); buf.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)))
  const h = createHmac('sha1', key).update(buf).digest(); const o = h[h.length - 1] & 0xf
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0')
}
async function mailLink(email, pattern) {
  const safe = email.replace(/[^a-z0-9]/gi, '_')
  for (let i = 0; i < 40; i++) {
    for (const f of readdirSync('qa/mail').filter((n) => n.endsWith(`-${safe}.html`)).sort().reverse()) {
      const m = readFileSync(`qa/mail/${f}`, 'utf8').match(pattern)
      if (m) return m[0].replaceAll('&amp;', '&')
    }
    await new Promise((r) => setTimeout(r, 250))
  }
  return null
}

const stamp = Date.now()
const email = `auth${stamp}@test.local`
const pw = 'correct-horse-battery-9', pw2 = 'a-different-long-password-7'

console.log('1. Sign up')
const a = new Browser()
check('a short password is refused', (await a.post('/sign-up/email', { name: 'Ayo', email: `short${stamp}@test.local`, password: 'short1' })).status >= 400)
const up = await a.post('/sign-up/email', { name: 'Ayo', email, password: pw })
check('sign up works', up.status === 200, up.json)
const sessionCookie = up.cookies.find((c) => /session_token=/.test(c)) ?? ''
check('the session cookie is hidden from page scripts and other sites', /HttpOnly/i.test(sessionCookie) && /SameSite=Lax/i.test(sessionCookie), sessionCookie.replace(/=[^;]+/, '=…'))
const [row] = await q('select a.password, u.role from "Account" a join "User" u on u.id = a."userId" where u.email = $1', [email])
check('the password is stored scrambled, never as typed', !!row?.password && !row.password.includes(pw) && row.password.length > 60)
check('a new account is a customer', row?.role === 'customer', row?.role)
await new Browser().post('/sign-up/email', { name: 'Mallory', email: `m${stamp}@test.local`, password: pw, role: 'admin' })
const [m] = await q('select role from "User" where email = $1', [`m${stamp}@test.local`])
check('nobody can sign up as admin', !m || m.role === 'customer', m?.role)
await a.post('/update-user', { role: 'admin' })
check('nobody can make themselves admin later', (await q('select role from "User" where email = $1', [email]))[0].role === 'customer')
const confirm = await mailLink(email, /http[^"\s<]*\/api\/auth\/verify-email[^"\s<]*/)
check('a confirm-your-email link is sent', !!confirm)
if (confirm) await a.req(confirm.replace(BASE, ''))
check('the link confirms the address', (await q('select "emailVerified" from "User" where email = $1', [email]))[0].emailVerified === true)

console.log('2. Sign out and sign in')
const oldCookie = new Map(a.jar)
await a.post('/sign-out', {})
check('signed out', (await a.user()) === null)
const stolen = new Browser(); stolen.jar = oldCookie
stolen.jar.delete('better-auth.session_data')
check('the old cookie no longer works after signing out', (await stolen.user()) === null)
const wrong = await new Browser().post('/sign-in/email', { email, password: 'not-the-password-1' })
const unknown = await new Browser().post('/sign-in/email', { email: `nobody${stamp}@test.local`, password: pw })
check('a wrong password is refused', wrong.status === 401, wrong.status)
check('an unknown email looks exactly the same', unknown.status === wrong.status && unknown.json?.code === wrong.json?.code, [wrong.json?.code, unknown.json?.code])
check('the right password works', (await a.post('/sign-in/email', { email, password: pw })).status === 200 && (await a.user())?.email === email)

console.log('3. Other websites cannot act for a signed-in person')
const cross = await a.req('/api/auth/sign-out', { method: 'POST', body: {}, headers: { origin: 'https://evil.example' } })
check('a request from another website is refused', cross.status === 403, cross.status)
const away = await new Browser().post('/request-password-reset', { email, redirectTo: 'https://evil.example/steal' })
check('a reset link cannot be pointed at another website', away.status === 403, away.status)

console.log('4. Password reset')
const asked = await new Browser().post('/request-password-reset', { email, redirectTo: '/reset-password' })
const nobody = await new Browser().post('/request-password-reset', { email: `nobody${stamp}@test.local`, redirectTo: '/reset-password' })
check('asking for a reset does not reveal who has an account', asked.status === 200 && nobody.status === 200, [asked.status, nobody.status])
const link = await mailLink(email, /http[^"\s<]*\/api\/auth\/reset-password\/[^"\s<]*/)
check('the reset link is emailed', !!link)
const token = link?.match(/reset-password\/([^?]+)/)?.[1]
check('the new password is accepted', (await new Browser().post('/reset-password', { token, newPassword: pw2 })).status === 200)
check('the link works only once', (await new Browser().post('/reset-password', { token, newPassword: 'yet-another-password-3' })).status >= 400)
a.jar.delete('better-auth.session_data')
check('other devices are signed out by the reset', (await a.user()) === null)
check('the old password stops working', (await new Browser().post('/sign-in/email', { email, password: pw })).status === 401)

console.log('5. Two-factor sign-in')
const b = new Browser()
await b.post('/sign-in/email', { email, password: pw2 })
const en = await b.post('/two-factor/enable', { password: pw2 })
check('it can be switched on', en.status === 200 && !!en.json?.totpURI, en.json)
const secret = new URL(en.json.totpURI).searchParams.get('secret')
check('a first code confirms it', (await b.post('/two-factor/verify-totp', { code: totp(secret) })).status === 200)
const backup = en.json.backupCodes?.[0]
const c = new Browser()
const half = await c.post('/sign-in/email', { email, password: pw2 })
check('now the password alone does not sign in', half.json?.twoFactorRedirect === true && (await c.user()) === null, half.json)
check('a wrong code is refused', (await c.post('/two-factor/verify-totp', { code: totp(secret) === '000000' ? '111111' : '000000' })).status >= 400)
check('the right code signs in', (await c.post('/two-factor/verify-totp', { code: totp(secret) })).status === 200 && (await c.user())?.email === email)
const d = new Browser(); await d.post('/sign-in/email', { email, password: pw2 })
check('a backup code signs in', (await d.post('/two-factor/verify-backup-code', { code: backup })).status === 200)
const e = new Browser(); await e.post('/sign-in/email', { email, password: pw2 })
check('the same backup code cannot be used twice', (await e.post('/two-factor/verify-backup-code', { code: backup })).status >= 400)

console.log('6. Guessing is slowed down')
await calm()
const tries = []
for (let i = 0; i < 7; i++) tries.push((await new Browser().post('/sign-in/email', { email, password: `guess-number-${i}-xx` }, { keepLimits: true, headers: { 'x-forwarded-for': '10.88.0.1' } })).status)
check('after 5 wrong passwords in a minute, sign-in is refused', tries.slice(0, 5).every((s) => s === 401) && tries.slice(5).every((s) => s === 429), tries)
const other = await new Browser().post('/sign-in/email', { email, password: pw2 }, { keepLimits: true, headers: { 'x-forwarded-for': '10.88.0.2' } })
check('someone else, elsewhere, is not locked out by that', other.status === 200, other.status)

await calm()
await db.end()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
