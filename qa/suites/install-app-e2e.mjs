// Getting the ALLIO app from the website (T-029), before the app stores:
// the install manifest, the service worker, the offline page, the "Get the
// app" page and the Apple home-screen tags. Server side; install-app-ui
// checks the same in Chrome. Run from the repo root with the app on :3300.
const BASE = process.env.BASE ?? 'http://localhost:3300'
let pass = 0, fail = 0
const check = (n, ok, x = '') => (ok ? (pass++, console.log(`  PASS ${n}`)) : (fail++, console.log(`  FAIL ${n} ${typeof x === 'string' ? x : JSON.stringify(x).slice(0, 300)}`)))
const get = async (path) => { const r = await fetch(BASE + path, { redirect: 'manual' }); const buf = Buffer.from(await r.arrayBuffer()); return { status: r.status, headers: r.headers, buf, text: buf.toString('utf8') } }
const head = (h) => h.slice(0, h.indexOf('</head>') + 7)
const metaName = (h, k) => ((head(h).match(new RegExp(`<meta[^>]*name="${k}"[^>]*content="([^"]*)"`)) ?? [])[1] ?? null)
const png = (b) => (b[0] === 0x89 && b[1] === 0x50 ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null)

console.log('1. Install manifest')
const man = await get('/manifest.webmanifest')
let m = {}; try { m = JSON.parse(man.text) } catch {}
check('manifest is served as JSON', man.status === 200 && /json/.test(man.headers.get('content-type') ?? ''), man.status)
check('name and short name are ALLIO', m.name === 'ALLIO' && m.short_name === 'ALLIO', [m.name, m.short_name])
check('it has a fixed id, so an installed app stays the same app after updates', m.id === '/', m.id)
check('it opens at the home page and covers the whole site', m.start_url === '/' && m.scope === '/', [m.start_url, m.scope])
check('it opens like an app, without the browser bar', m.display === 'standalone', m.display)
check('splash and bar colours are the brand ivory', m.background_color === '#f4f0e8' && m.theme_color === '#f4f0e8', [m.background_color, m.theme_color])
check('description says what ALLIO is, without the old name', typeof m.description === 'string' && m.description.length >= 30 && !/Lux/.test(m.description), m.description)
const icons = m.icons ?? []
const icon = (size, purpose) => icons.find((i) => i.sizes === size && (i.purpose ?? 'any') === purpose)
check('icons: 192 and 512 for any use, 512 maskable for Android', !!(icon('192x192', 'any') && icon('512x512', 'any') && icon('512x512', 'maskable')), icons)
for (const i of icons) { const r = await get(i.src); const d = png(r.buf); check(`icon ${i.src} is served at ${i.sizes}`, r.status === 200 && !!d && `${d[0]}x${d[1]}` === i.sizes, { status: r.status, d }) }
const shots = m.screenshots ?? []
check('screenshots for phones (narrow) and computers (wide), so Android shows a full install sheet', shots.some((s) => s.form_factor === 'narrow') && shots.some((s) => s.form_factor === 'wide'), shots.map((s) => s.form_factor))
for (const s of shots) { const r = await get(s.src); const d = png(r.buf); check(`screenshot ${s.src} is served at ${s.sizes} with a label`, r.status === 200 && !!d && `${d[0]}x${d[1]}` === s.sizes && !!s.label, { status: r.status, d, label: s.label }) }
const sc = m.shortcuts ?? []
check('long-press shortcuts: browse the catalogue and chat with ALLIO', sc.some((s) => /catalog/i.test(s.url)) && sc.some((s) => /chat/i.test(s.name)), sc.map((s) => [s.name, s.url]))

console.log('2. Service worker')
const sw = await get('/sw.js')
check('/sw.js is served as JavaScript', sw.status === 200 && /javascript/.test(sw.headers.get('content-type') ?? ''), [sw.status, sw.headers.get('content-type')])
check('/sw.js is never cached by the browser, so fixes arrive at once', /no-cache|no-store|max-age=0/.test(sw.headers.get('cache-control') ?? ''), sw.headers.get('cache-control'))
check('it shows the offline page when there is no connection', /\/offline/.test(sw.text))
check('it never stores account, admin, checkout, sign-in or API responses', ['/api/', '/admin', '/account', '/checkout', '/sign-in', '/dashboard'].every((p) => sw.text.includes(p)))
check('it only handles GET requests (payments and forms always go to the server)', /method\s*!==\s*'GET'/.test(sw.text))
check('it names its cache with a version, so old copies are cleared on update', /allio-v\d+/.test(sw.text))

console.log('3. Offline page')
const off = await get('/offline')
check('/offline answers 200', off.status === 200, off.status)
check('/offline says the connection dropped and names ALLIO', /offline|connection/i.test(off.text) && /ALLIO/.test(off.text))
check('/offline is kept out of search results', /noindex/.test(metaName(off.text, 'robots') ?? '') || /noindex/.test(off.headers.get('x-robots-tag') ?? ''))

console.log('4. Get the app page')
const app = await get('/app')
check('/app answers 200', app.status === 200, app.status)
check('/app title is "Get the ALLIO app"', /Get the ALLIO app/.test((head(app.text).match(/<title>([^<]*)/) ?? [])[1] ?? ''))
check('/app explains iPhone and iPad: Share, then Add to Home Screen', /Share/.test(app.text) && /Add to Home Screen/.test(app.text))
check('/app explains Android: Install app', /Android/.test(app.text) && /Install/.test(app.text))
check('/app explains computers (Chrome and Edge)', /Chrome/.test(app.text) && /Edge/.test(app.text))
check('/app does not claim an App Store or Play Store listing yet', !/apps\.apple\.com|play\.google\.com/.test(app.text))
const home = await get('/')
check('the footer links to the Get the app page', /href="\/app"/.test(home.text))

console.log('5. Home-screen tags for iPhone')
check('Apple home-screen title is ALLIO', metaName(home.text, 'apple-mobile-web-app-title') === 'ALLIO', metaName(home.text, 'apple-mobile-web-app-title'))
check('it opens full screen from the home screen', metaName(home.text, 'mobile-web-app-capable') === 'yes' || metaName(home.text, 'apple-mobile-web-app-capable') === 'yes')
check('the Apple icon is linked', /<link[^>]*rel="apple-touch-icon"[^>]*>/.test(head(home.text)))
check('the manifest is linked', /<link[^>]*rel="manifest"[^>]*href="\/manifest\.webmanifest"/.test(head(home.text)))

console.log(`${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
