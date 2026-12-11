// The six faults from the design audit (T-028), measured in headless Chrome:
// readable text, a focus outline that shows on dark ground, form boxes you can
// see, a header and footer that stay on one line on tablets, a moving strip you
// can stop, and photos that show even if scripts fail.
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const BASE = process.env.BASE ?? 'http://localhost:3300'
const OUT = process.env.OUT ?? 'qa/out'
mkdirSync(OUT, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let pass = 0, fail = 0
const check = (n, ok, x = '') => (ok ? (pass++, console.log(`  PASS ${n}`)) : (fail++, console.log(`  FAIL ${n} ${typeof x === 'string' ? x : JSON.stringify(x).slice(0, 300)}`)))

const chrome = spawn(process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=9381', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'ap-'))}`, '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' })
let t; for (let i = 0; i < 60; i++) { try { t = await (await fetch('http://127.0.0.1:9381/json')).json(); break } catch { await sleep(500) } }
const ws = new WebSocket(t.find((x) => x.type === 'page').webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r))
let id = 0; const pend = new Map()
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } }
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
const ev = async (x) => (await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true })).result?.result?.value
const shot = async (n) => writeFileSync(join(OUT, n), Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 60 })).result.data, 'base64'))
await send('Page.enable'); await send('Runtime.enable')
const size = (width, height = 900) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 })
async function load(path) { await send('Page.navigate', { url: BASE + path }); for (let i = 0; i < 200; i++) { await sleep(250); if ((await ev('document.readyState')) === 'complete') break } await sleep(1800) }

// Contrast helpers, run inside the page.
const LIB = `const rgb = (c) => c.match(/[\\d.]+/g).slice(0, 3).map(Number);
  const lum = (c) => { const [r, g, b] = rgb(c).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) };
  const behind = (el) => { for (let n = el; n; n = n.parentElement) { const c = getComputedStyle(n).backgroundColor; if (!/rgba\\(.*, 0\\)|transparent/.test(c)) return c } return 'rgb(244, 240, 232)' };`
const run = (body) => ev(`(() => { ${LIB} ${body} })()`)

console.log('1. The Partners page can be read')
await size(1280)
await load('/partners')
const p = await run(`const el = [...document.querySelectorAll('main p, p')].find((e) => e.textContent.startsWith('Residences, supercars')); return el ? ratio(getComputedStyle(el).color, behind(el)) : 0`)
check('the opening paragraph stands out from the page (4.5:1 or better)', p >= 4.5, p)

console.log('2. The keyboard outline shows on dark ground')
await load('/')
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Shift' })
for (const label of ['Explore the Collection', 'Ask ALLIO', 'Prime Real Estate']) {
  const r = await run(`const hero = document.querySelector('section'); const el = [...hero.querySelectorAll('a,button')].find((e) => e.textContent.trim().toLowerCase() === ${JSON.stringify(label.toLowerCase())}); if (!el) return null; el.focus({ focusVisible: true }); const s = getComputedStyle(el); return { style: s.outlineStyle, ratio: ratio(s.outlineColor, 'rgb(20, 19, 15)') }`)
  check(`hero "${label}": outline is visible against the dark photo`, !!r && r.style !== 'none' && r.ratio >= 3, r)
}
const light = await run(`const el = document.querySelector('footer a'); el.focus({ focusVisible: true }); return ratio(getComputedStyle(el).outlineColor, 'rgb(244, 240, 232)')`)
check('on the light page the outline stays dark', light >= 3, light)

console.log('3. Form boxes can be seen')
for (const path of ['/catalog', '/contact', '/sign-in']) {
  await load(path)
  const worst = await run(`const f = [...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=hidden]), select, textarea')].filter((e) => e.offsetWidth > 0 && parseFloat(getComputedStyle(e).borderTopWidth) > 0 && !e.closest('.cf-turnstile')); return { n: f.length, worst: Math.min(...f.map((e) => ratio(getComputedStyle(e).borderTopColor, behind(e.parentElement)))) }`)
  check(`${path}: every field edge is 3:1 or better`, worst.n > 0 && worst.worst >= 3, worst)
}

console.log('4. Header, footer and buttons stay on one line')
const wrapped = (sel) => run(`return [...document.querySelectorAll(${JSON.stringify(sel)})].filter((e) => e.offsetWidth > 0).filter((e) => { const r = document.createRange(); r.selectNodeContents(e); const tops = [...r.getClientRects()].filter((c) => c.width > 1).map((c) => c.top + c.height / 2); return tops.length && Math.max(...tops) - Math.min(...tops) > 12 }).map((e) => e.textContent.trim())`)
for (const width of [320, 768, 1024, 1280]) {
  await size(width)
  await load('/')
  const w = await wrapped('header a, header button, footer ul a')
  check(`${width}px: no header or footer link breaks onto two lines`, w.length === 0, w)
  const b = await run(`return [...document.querySelectorAll('a,button')].filter((e) => /^(reserve your dates|ask lux|explore the collection)$/i.test(e.textContent.trim()) && e.offsetWidth > 0).filter((e) => { const r = document.createRange(); r.selectNodeContents(e); const c = [...r.getClientRects()].filter((x) => x.width > 1).map((x) => x.top + x.height / 2); return Math.max(...c) - Math.min(...c) > 12 }).map((e) => e.textContent.trim())`)
  check(`${width}px: the main buttons are one line`, b.length === 0, b)
  check(`${width}px: nothing runs off the side`, await ev('document.documentElement.scrollWidth <= innerWidth + 1'))
  check(`${width}px: there is a way to the catalog (links or a menu button)`, await ev(`[...document.querySelectorAll('header a[href="/catalog"], header button[aria-label="Toggle menu"]')].some((e) => e.offsetWidth > 0)`))
  if (width === 768) await shot('polish-tablet.jpg')
}
await size(320); await load('/partners')
const narrow = await run(`return [...document.querySelectorAll('a,button')].filter((e) => /^(apply to become a partner|talk to our partner team)$/i.test(e.textContent.trim())).map((e) => ({ t: e.textContent.trim(), fits: e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().right <= innerWidth + 1 && e.getBoundingClientRect().height <= 56 }))`)
check('320px: both Partners buttons are one line and fit', narrow.length === 2 && narrow.every((x) => x.fits), narrow)
await size(768); await load('/')
await ev(`document.querySelector('header button[aria-label="Toggle menu"]')?.click()`); await sleep(500)
check('768px: the menu opens and holds Catalog and Book a Call', await ev(`['/catalog', '/contact'].every((h) => [...document.querySelectorAll('nav a[href="' + h + '"]')].some((e) => e.offsetWidth > 0))`))

console.log('5. The moving strip can be stopped')
await size(1280); await load('/')
const state = () => ev(`getComputedStyle(document.querySelector('.animate-marquee')).animationPlayState`)
check('it moves to begin with', (await state()) === 'running', await state())
const had = await ev(`(() => { const c = document.querySelector('input[aria-label="Pause moving text"]'); c?.click(); return !!c })()`)
check('a "Pause moving text" control stops it', had && (await state()) === 'paused', { had, state: await state() })
await ev(`document.querySelector('input[aria-label="Pause moving text"]')?.click()`)
check('and starts it again', had && (await state()) === 'running', await state())

console.log('6. Photos show even if scripts fail')
await send('Emulation.setScriptExecutionDisabled', { value: true })
await send('Page.navigate', { url: BASE + '/catalog' }); await sleep(5000)
await send('Emulation.setScriptExecutionDisabled', { value: false })
const cards = await ev(`[...document.querySelectorAll('.lux-card img')].map((i) => { let o = 1; for (let n = i; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o })`)
check('listing photos are visible with scripts off', !!cards?.length && cards.every((o) => o === 1), cards?.slice(0, 5))

ws.close(); chrome.kill()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
