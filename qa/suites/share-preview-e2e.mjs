// What a shared link looks like in WhatsApp, Facebook, X, Telegram, Slack and
// the rest, through the real pages of the local build. Written before the
// build (2026-10-24). The founder's words: the link must show a real image;
// a listing shared on its own must show that product's photo; every link must
// be live; the tab icon must be clear and simple.
import http from 'node:http'
import sharp from 'sharp'
import pg from 'pg'
import { refreshCatalog } from './_catalog.mjs'

const BASE = process.env.BASE ?? 'http://localhost:3300'
const db = new pg.Client({ connectionString: (process.env.TEST_DB_URL ?? 'postgres://postgres:postgres@localhost:55432/template1?sslmode=disable') })
await db.connect()
const q = (s, p) => db.query(s, p).then((r) => r.rows)
let pass = 0, fail = 0
const check = (n, ok, x = '') => (ok ? (pass++, console.log(`  PASS ${n}`)) : (fail++, console.log(`  FAIL ${n} ${typeof x === 'string' ? x : JSON.stringify(x).slice(0, 300)}`)))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const stamp = Date.now()
const get = async (path, headers = {}) => {
  const t0 = Date.now()
  const res = await fetch(path.startsWith('http') ? path : BASE + path, { redirect: 'manual', headers })
  const buf = Buffer.from(await res.arrayBuffer())
  return { status: res.status, headers: res.headers, buf, text: buf.toString('utf8'), ms: Date.now() - t0 }
}
const head = (html) => html.slice(0, html.indexOf('</head>') + 7)
const meta = (html, key, attr = 'property') => {
  const m = [...head(html).matchAll(/<meta\s+[^>]*>/g)].map((x) => x[0]).find((t) => new RegExp(`${attr}="${key}"`).test(t))
  const c = m?.match(/content="([^"]*)"/)
  return c ? c[1].replaceAll('&amp;', '&').replaceAll('&#x27;', "'").replaceAll('&quot;', '"') : null
}
const links = (html, rel) => [...head(html).matchAll(/<link\s+[^>]*>/g)].map((x) => x[0]).filter((t) => new RegExp(`rel="${rel}"`).test(t)).map((t) => ({ href: (t.match(/href="([^"]*)"/) ?? [])[1], type: (t.match(/type="([^"]*)"/) ?? [])[1], sizes: (t.match(/sizes="([^"]*)"/) ?? [])[1] }))
const MAX = 300_000

// A tiny fingerprint of a picture: 24x13 greyscale, for "is this the same photo".
const fingerprint = async (buf) => Array.from(await sharp(buf).resize(24, 13, { fit: 'fill' }).greyscale().raw().toBuffer())
const corr = (a, b) => { const n = a.length, ma = a.reduce((s, v) => s + v, 0) / n, mb = b.reduce((s, v) => s + v, 0) / n; let num = 0, da = 0, db2 = 0; for (let i = 0; i < n; i++) { num += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db2 += (b[i] - mb) ** 2 } return num / Math.sqrt(da * db2 || 1) }

const VILLA = 'https://images.unsplash.com/photo-1613490493576-7fde63acd811'
const CAR = 'https://images.unsplash.com/photo-1544636331-e26879cd4d9b'

console.log('Setup')
await q('delete from "RateLimit"')
let hits = 0
const trap = http.createServer((req, res) => { hits++; res.end('trap') })
await new Promise((r) => trap.listen(0, '127.0.0.1', r))
const trapPort = trap.address().port
const mk = async (key, title, category, sub, mode, price, display, loc, images, published = true) => {
  const slug = `og-${key}-${stamp}`
  await q(`insert into "Listing" (id,title,slug,category,description,price,"priceDisplay",location,country,images,specs,features,mode,subcategory,published,"updatedAt") values (gen_random_uuid(),$1,$2,$3,'A fine place with space, light and a private entrance for guests and staff.',$4,$5,$6,'Nigeria',$7,'{}',ARRAY[]::text[],$8,$9,$10,now())`, [title, slug, category, price, display, loc, images, mode, sub, published])
  return slug
}
const S = {
  villa: await mk('villa', 'Og Villa Sale', 'real_estate', 'for_sale', 'sale', 450_000_000, '₦450,000,000', 'Ikoyi, Lagos', [`${VILLA}?w=1600&q=80`]),
  car: await mk('car', 'Og Car Hire', 'supercar', 'car_rental', 'booking', 350_000, '₦350,000', 'Victoria Island, Lagos', [`${CAR}?w=1600&q=80`]),
  chef: await mk('chef', 'Og Chef', 'private_services', 'private_chef', 'booking', 45_000, '₦45,000', 'Ikoyi, Lagos', []),
  draft: await mk('draft', 'Og Draft Secret', 'real_estate', 'for_sale', 'sale', 1, '₦1', 'Lagos', [`${VILLA}?w=800`], false),
  ssrf: await mk('ssrf', 'Og Local Address', 'real_estate', 'for_sale', 'sale', 1_000_000, '₦1,000,000', 'Lagos', [`http://127.0.0.1:${trapPort}/x.jpg`]),
  meta: await mk('meta', 'Og Cloud Address', 'real_estate', 'for_sale', 'sale', 1_000_000, '₦1,000,000', 'Lagos', ['http://169.254.169.254/latest/meta-data/']),
  file: await mk('file', 'Og File Address', 'real_estate', 'for_sale', 'sale', 1_000_000, '₦1,000,000', 'Lagos', ['file:///etc/hosts']),
  other: await mk('other', 'Og Other Host', 'real_estate', 'for_sale', 'sale', 1_000_000, '₦1,000,000', 'Lagos', ['https://example.com/x.jpg']),
}
await refreshCatalog(BASE, q)
const catOf = { villa: 'real-estate', car: 'supercars', chef: 'private-services' }
for (const k of ['villa', 'car', 'chef']) for (let i = 0; i < 40; i++) { if ((await get(`/catalog/${catOf[k]}/${S[k]}`)).status === 200) break; await sleep(1500) }
const source = async (u) => Buffer.from(await (await fetch(u)).arrayBuffer())
// The same photo, cut to the same 1200x630 shape the preview uses, so we compare like with like.
const cut = async (u) => fingerprint(await sharp(await source(u)).resize(1200, 630, { fit: 'cover' }).toBuffer())
const srcVilla = await cut(`${VILLA}?w=1200&q=80`), srcCar = await cut(`${CAR}?w=1200&q=80`)

console.log('1. The preview image for the home page is a real photograph')
let r = await get('/og/home')
check('it loads (200) as a JPEG', r.status === 200 && /image\/jpeg/.test(r.headers.get('content-type') ?? ''), [r.status, r.headers.get('content-type')])
let md = await sharp(r.buf).metadata().catch(() => ({}))
check('it is 1200 by 630 (the size every app expects)', md.width === 1200 && md.height === 630 && md.format === 'jpeg', md)
check(`it is small enough for WhatsApp (under ${MAX / 1000} KB) and not empty`, r.buf.length <= MAX && r.buf.length > 20_000, r.buf.length)
let st = await sharp(r.buf).stats()
check('it is a photograph, not a flat card of text (rich in detail and colour)', st.entropy >= 5.5 && st.channels.reduce((s, c) => s + c.stdev, 0) / 3 >= 25, { entropy: st.entropy, stdev: st.channels.map((c) => Math.round(c.stdev)) })
check('it is neither nearly black nor nearly white', (() => { const m = st.channels.reduce((s, c) => s + c.mean, 0) / 3; return m > 35 && m < 215 })(), st.channels.map((c) => Math.round(c.mean)))
check('shared caches may keep it (public, with an edge lifetime of at least an hour)', /public/.test(r.headers.get('cache-control') ?? '') && Number((/s-maxage=(\d+)/.exec(r.headers.get('cache-control') ?? '') ?? [])[1]) >= 3600, r.headers.get('cache-control'))
check('it sets no cookie and is not sniffable', !r.headers.get('set-cookie') && /nosniff/i.test(r.headers.get('x-content-type-options') ?? ''))
r = await get('/opengraph-image')
check('the old address people already shared still works (a photo, not a 404)', r.status === 200 && /image\/jpeg/.test(r.headers.get('content-type') ?? ''), [r.status, r.headers.get('content-type')])

console.log('2. A category shows its own photo')
const seen = new Map()
for (const key of ['real-estate', 'supercars', 'yachts', 'shortlets', 'decor', 'commercial', 'lifestyle', 'executive-services', 'private-services']) {
  r = await get(`/og/category/${key}`)
  md = await sharp(r.buf).metadata().catch(() => ({}))
  check(`${key}: 1200 by 630 JPEG under ${MAX / 1000} KB`, r.status === 200 && md.format === 'jpeg' && md.width === 1200 && md.height === 630 && r.buf.length <= MAX, [r.status, md.format, md.width, md.height, r.buf.length])
  seen.set(key, await fingerprint(r.buf))
}
check('different categories show different photos', new Set([...seen.values()].map((f) => f.slice(0, 40).join(','))).size >= 7)
r = await get('/og/category/not-a-category')
check('an unknown category is a 404, not a crash', r.status === 404, r.status)
r = await get('/og/category/..%2F..%2Fetc')
check('a path trick in the category is a 404 too', r.status === 404 || r.status === 400, r.status)

console.log('3. A listing shared on its own shows THAT product')
r = await get(`/og/listing/${S.villa}`)
md = await sharp(r.buf).metadata().catch(() => ({}))
check('the villa preview is a 1200 by 630 JPEG under the limit', r.status === 200 && md.format === 'jpeg' && md.width === 1200 && md.height === 630 && r.buf.length <= MAX && /public/.test(r.headers.get('cache-control') ?? ''), [r.status, md.format, md.width, md.height, r.buf.length])
const villaFp = await fingerprint(r.buf)
r = await get(`/og/listing/${S.car}`)
const carFp = await fingerprint(r.buf)
check('the villa preview is the villa photo (matches the listing’s own picture)', corr(villaFp, srcVilla) > 0.8, corr(villaFp, srcVilla))
check('the car preview is the car photo', corr(carFp, srcCar) > 0.8, corr(carFp, srcCar))
check('the two previews are different pictures', corr(villaFp, carFp) < 0.7, corr(villaFp, carFp))
check('a car photo does not look like the villa photo', corr(carFp, srcVilla) < 0.7 && corr(villaFp, srcCar) < 0.7)
const again = await get(`/og/listing/${S.villa}`)
check('asking again is not slow (under 5 seconds)', again.ms < 5000, again.ms)
r = await get(`/og/listing/${S.chef}`)
md = await sharp(r.buf).metadata().catch(() => ({}))
check('a listing with no photo still gets a real preview (its category photo)', r.status === 200 && md.format === 'jpeg' && md.width === 1200 && (await sharp(r.buf).stats()).entropy >= 5, [r.status, md.format])
r = await get(`/og/listing/${S.draft}`)
check('an unpublished listing has no preview (404): its photo must not leak', r.status === 404, r.status)
for (const bad of ['does-not-exist', '..%2F..%2Fetc%2Fpasswd', 'a'.repeat(400), '%00', '%E0%A4%A']) {
  r = await get(`/og/listing/${bad}`)
  check(`a bad slug (${bad.slice(0, 18)}…) is a 404 or 400, never a 500`, r.status === 404 || r.status === 400, r.status)
}

console.log('4. The preview cannot be aimed at our own network')
for (const [label, key] of [['a local address', 'ssrf'], ['the cloud metadata address', 'meta'], ['a file address', 'file'], ['an unlisted website', 'other']]) {
  r = await get(`/og/listing/${S[key]}`)
  md = await sharp(r.buf).metadata().catch(() => ({}))
  check(`${label} in a listing is never fetched: the preview falls back to a photo, still 200`, r.status === 200 && md.format === 'jpeg' && md.width === 1200, [r.status, md.format])
}
check('the local test server was never contacted', hits === 0, hits)

console.log('5. The page tells apps where the picture is')
const page = async (path, headers) => { const x = await get(path, headers); return { ...x, html: x.text } }
const expectImg = { '/': '/og/home', '/catalog': '/og/home', '/discover': '/og/home', '/about': '/og/home', '/contact': '/og/home', '/partners': '/og/home', '/catalog/real-estate': '/og/category/real-estate', '/catalog/supercars': '/og/category/supercars', '/catalog/yachts': '/og/category/yachts', '/catalog/private-services': '/og/category/private-services', [`/catalog/real-estate/${S.villa}`]: `/og/listing/${S.villa}`, [`/catalog/supercars/${S.car}`]: `/og/listing/${S.car}`, [`/catalog/private-services/${S.chef}`]: `/og/listing/${S.chef}` }
for (const [path, want] of Object.entries(expectImg)) {
  const p = await page(path)
  const img = meta(p.html, 'og:image')
  check(`${path}: og:image is the right picture (${want}), written as a full address`, p.status === 200 && img === BASE + want, [p.status, img])
  check(`${path}: size, type and a description of the picture are declared`, meta(p.html, 'og:image:width') === '1200' && meta(p.html, 'og:image:height') === '630' && /image\/jpeg/.test(meta(p.html, 'og:image:type') ?? '') && (meta(p.html, 'og:image:alt') ?? '').length > 3, [meta(p.html, 'og:image:width'), meta(p.html, 'og:image:type'), meta(p.html, 'og:image:alt')])
  check(`${path}: X and the others get the same big picture`, meta(p.html, 'twitter:card', 'name') === 'summary_large_image' && meta(p.html, 'twitter:image', 'name') === img, [meta(p.html, 'twitter:card', 'name'), meta(p.html, 'twitter:image', 'name')])
  check(`${path}: a title, a description under 200 characters, the address and the site name`, !!meta(p.html, 'og:title') && (meta(p.html, 'og:description') ?? '').length > 20 && (meta(p.html, 'og:description') ?? '').length <= 200 && (meta(p.html, 'og:url') ?? '').startsWith(BASE) && meta(p.html, 'og:site_name') === 'Lux Catalog', [meta(p.html, 'og:title'), (meta(p.html, 'og:description') ?? '').length])
}
const vp = await page(`/catalog/real-estate/${S.villa}`)
check('the villa’s preview words name it and give the price and the place', /Og Villa Sale/.test(meta(vp.html, 'og:title') ?? '') && /₦450,000,000 · Ikoyi, Lagos/.test(meta(vp.html, 'og:description') ?? ''), [meta(vp.html, 'og:title'), meta(vp.html, 'og:description')])
check('the picture is described by the listing’s name', /Og Villa Sale/.test(meta(vp.html, 'og:image:alt') ?? ''), meta(vp.html, 'og:image:alt'))
const cp = await page(`/catalog/supercars/${S.car}`)
check('a nightly or daily price keeps its unit in the words', /₦350,000 per day · Victoria Island, Lagos/.test(meta(cp.html, 'og:description') ?? ''), meta(cp.html, 'og:description'))
check('two listings never share a preview title', meta(vp.html, 'og:title') !== meta(cp.html, 'og:title'))
check('no address on a local build mentions vercel.app (the domain can change without edits)', !/vercel\.app/.test(vp.html.slice(0, 60000)))

console.log('6. Every app’s link checker gets the same thing')
const UAS = { WhatsApp: 'WhatsApp/2.23.20.0 A', Facebook: 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)', X: 'Twitterbot/1.0', Slack: 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)', LinkedIn: 'LinkedInBot/1.0 (compatible; Mozilla/5.0)', Telegram: 'TelegramBot (like TwitterBot)', Discord: 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)', iMessage: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Applebot/0.1' }
for (const [name, ua] of Object.entries(UAS)) {
  const p = await page(`/catalog/real-estate/${S.villa}`, { 'user-agent': ua })
  const img = meta(p.html, 'og:image')
  const i = img ? await get(img, { 'user-agent': ua }) : { status: 0, headers: new Headers(), buf: Buffer.alloc(0) }
  check(`${name}: the page opens (no redirect, no block), carries the preview tags, and the picture loads as a JPEG`, p.status === 200 && img === `${BASE}/og/listing/${S.villa}` && i.status === 200 && /image\/jpeg/.test(i.headers.get('content-type') ?? '') && i.buf.length <= MAX, [p.status, img, i.status])
}
const robots = await get('/robots.txt')
check('robots.txt lets crawlers fetch the preview pictures', !/Disallow:\s*\/og/.test(robots.text) && !/Disallow:\s*\/opengraph/.test(robots.text) && !/Disallow:\s*\/icon/.test(robots.text) && !/Disallow:\s*\/favicon/.test(robots.text))
check('the preview pictures are not blocked by a noindex header that would stop some apps', !/noindex/i.test((await get('/og/home')).headers.get('x-robots-tag') ?? ''))

console.log('7. Every page on the site has a live picture (sweep of the sitemap)')
const sm = (await get('/sitemap.xml')).text
const urls = [...sm.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => new URL(m[1]).pathname)
const imgs = new Map()
for (const u of urls) { const p = await page(u); const i = meta(p.html, 'og:image'); if (p.status === 200 && i) { if (!imgs.has(i)) imgs.set(i, []); imgs.get(i).push(u) } else if (p.status === 200) imgs.set(`none:${u}`, [u]) }
check(`every page in the sitemap (${urls.length}) names a preview picture`, ![...imgs.keys()].some((k) => k.startsWith('none:')), [...imgs.keys()].filter((k) => k.startsWith('none:')).slice(0, 5))
const bad = []
let done = 0
const list = [...imgs.keys()].filter((k) => !k.startsWith('none:')).slice(0, 50)
await Promise.all(Array.from({ length: 4 }, async (_, w) => { for (let i = w; i < list.length; i += 4) { const x = await get(list[i]); const m = await sharp(x.buf).metadata().catch(() => ({})); if (x.status !== 200 || m.format !== 'jpeg' || m.width !== 1200 || x.buf.length > MAX) bad.push(`${list[i]} -> ${x.status} ${m.format} ${x.buf.length}`); done++ } }))
check(`all ${list.length} distinct preview pictures load as 1200x630 JPEGs under ${MAX / 1000} KB`, bad.length === 0 && done === list.length, bad.slice(0, 4))

console.log('8. The icon: clear and simple')
const home = await page('/')
const icons = links(home.html, 'icon')
check('the page offers a vector icon and a classic one', icons.some((i) => /svg/.test(i.type ?? '') || /\.svg/.test(i.href ?? '')) && icons.some((i) => /ico|png/.test(i.type ?? '') || /\.ico|\.png|\/icon/.test(i.href ?? '')), icons)
check('the busy old logo drawing is no longer the tab icon', !icons.some((i) => /logo\.svg/.test(i.href ?? '')), icons)
const svgLink = icons.find((i) => /svg/.test(i.type ?? '') || /\.svg/.test(i.href ?? ''))
const svg = svgLink ? await get(new URL(svgLink.href, BASE).pathname + (new URL(svgLink.href, BASE).search ?? '')) : { status: 0, text: '', buf: Buffer.alloc(0), headers: new Headers() }
check('the vector icon loads as an SVG', svg.status === 200 && /svg/.test(svg.headers.get('content-type') ?? '') && /<svg/.test(svg.text), [svg.status, svg.headers.get('content-type')])
check('it is tiny and simple: under 1.5 KB, 6 shapes at most, no text, no picture, no gradient, no filter', svg.buf.length < 1500 && (svg.text.match(/<(rect|path|circle|polygon|line|ellipse)\b/g) ?? []).length <= 6 && !/<text|<image|Gradient|<filter|<style|font-/i.test(svg.text), [svg.buf.length, (svg.text.match(/<(rect|path|circle|polygon|line|ellipse)\b/g) ?? []).length])
check('it uses only the house colours (ink, ivory, brass), at most three', (() => { const cols = new Set([...svg.text.matchAll(/#[0-9a-fA-F]{6}\b/g)].map((m) => m[0].toLowerCase())); return cols.size >= 2 && cols.size <= 3 && [...cols].every((c) => ['#14130f', '#f4f0e8', '#c9a867'].includes(c)) })(), [...svg.text.matchAll(/#[0-9a-fA-F]{6}\b/g)].map((m) => m[0]))
const tiny = svg.status === 200 ? await sharp(svg.buf, { density: 600 }).resize(16, 16).flatten({ background: '#ffffff' }).raw().toBuffer() : Buffer.alloc(768)
const lum = []; for (let i = 0; i < tiny.length; i += 3) lum.push(0.2126 * tiny[i] + 0.7152 * tiny[i + 1] + 0.0722 * tiny[i + 2])
const rl = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
const hi = Math.max(...lum), lo = Math.min(...lum)
check('at 16 pixels the mark is still legible: strong contrast (7:1 or better)', (rl(hi) + 0.05) / (rl(lo) + 0.05) >= 7, [Math.round(hi), Math.round(lo)])
check('at 16 pixels the light mark fills a sensible part of the square (12% to 50%)', (() => { const f = lum.filter((v) => v > (hi + lo) / 2).length / lum.length; return f >= 0.12 && f <= 0.5 })())
const ico = await get('/favicon.ico')
const count = ico.buf.readUInt16LE(4)
const sizes = Array.from({ length: count }, (_, i) => ico.buf[6 + i * 16] || 256)
check('favicon.ico is a real icon file holding 16, 32 and 48 pixel pictures', ico.status === 200 && ico.buf.readUInt16LE(0) === 0 && ico.buf.readUInt16LE(2) === 1 && [16, 32, 48].every((s) => sizes.includes(s)), [ico.status, sizes])
check('each picture inside it is valid image data (PNG or bitmap)', Array.from({ length: count }, (_, i) => { const off = ico.buf.readUInt32LE(6 + i * 16 + 12); return ico.buf.slice(off, off + 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])) || ico.buf.readUInt32LE(off) === 40 }).every(Boolean))
const ap = links(home.html, 'apple-touch-icon')
check('there is an Apple touch icon', ap.length >= 1, ap)
const apImg = ap[0] ? await get(new URL(ap[0].href, BASE).pathname) : { status: 0, buf: Buffer.alloc(0) }
const apMd = await sharp(apImg.buf).metadata().catch(() => ({}))
check('it is a 180 by 180 PNG with no see-through parts (iPhones fill those with black)', apImg.status === 200 && apMd.format === 'png' && apMd.width === 180 && apMd.height === 180 && apMd.hasAlpha === false, apMd)
const apStats = await sharp(apImg.buf).stats().catch(() => ({ channels: [] }))
const distinct = new Set(); { const raw = await sharp(apImg.buf).removeAlpha().resize(45, 45, { kernel: 'nearest' }).raw().toBuffer().catch(() => Buffer.alloc(0)); for (let i = 0; i < raw.length; i += 3) distinct.add(`${raw[i] >> 5}${raw[i + 1] >> 5}${raw[i + 2] >> 5}`) }
check('it is simple: very few colours (not a busy drawing)', distinct.size > 0 && distinct.size <= 12, distinct.size)
const mf = await get('/manifest.webmanifest')
let mj = null; try { mj = JSON.parse(mf.text) } catch {}
const okIcons = []
for (const ic of mj?.icons ?? []) { const x = await get(new URL(ic.src, BASE).pathname); const m = await sharp(x.buf).metadata().catch(() => ({})); okIcons.push({ src: ic.src, want: ic.sizes, got: `${m.width}x${m.height}`, ok: x.status === 200 && m.format === 'png' && `${m.width}x${m.height}` === ic.sizes }) }
check('the app manifest lists 192 and 512 pixel icons, and every one is the size it says', ['192x192', '512x512'].every((s) => okIcons.some((i) => i.want === s)) && okIcons.every((i) => i.ok), okIcons)
check('one of them is marked maskable so Android does not crop the mark', (mj?.icons ?? []).some((i) => /maskable/.test(i.purpose ?? '')), mj?.icons)
check('the browser bar colour is set and matches the house colours', /#(14130f|f4f0e8)/i.test(meta(home.html, 'theme-color', 'name') ?? '') || /#(14130f|f4f0e8)/i.test(mj?.theme_color ?? ''), meta(home.html, 'theme-color', 'name'))

trap.close()
await q(`delete from "Listing" where slug like $1`, [`og-%-${stamp}`])
await db.end()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
