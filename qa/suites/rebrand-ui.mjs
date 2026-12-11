// The ALLIO rebrand (T-029) as a person sees it, in headless Chrome at phone
// and desktop widths: the logo, its name for screen readers, the tagline, the
// concierge button, the tab icon, and no old name anywhere on screen.
// Written before the rebrand: it fails until the rebrand is built.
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

const chrome = spawn(process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=9382', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'rb-'))}`, '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' })
let t; for (let i = 0; i < 60; i++) { try { t = await (await fetch('http://127.0.0.1:9382/json')).json(); break } catch { await sleep(500) } }
const ws = new WebSocket(t.find((x) => x.type === 'page').webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r))
let id = 0; const pend = new Map()
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } }
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
const ev = async (x) => (await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true })).result?.result?.value
const shot = async (n) => writeFileSync(join(OUT, n), Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 60 })).result.data, 'base64'))
await send('Page.enable'); await send('Runtime.enable')
const size = (width, height = 900) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 })
async function load(path) { await send('Page.navigate', { url: BASE + path }); for (let i = 0; i < 200; i++) { await sleep(250); if ((await ev('document.readyState')) === 'complete') break } await sleep(1800) }

for (const [label, w] of [['phone', 390], ['desktop', 1280]]) {
  await size(w)
  console.log(`${label} (${w}px)`)
  for (const path of ['/', '/catalog', '/partners', '/sign-in']) {
    await load(path)
    const seen = await ev(`(() => {
      const text = document.body.innerText
      const labels = [...document.querySelectorAll('[aria-label],[alt],[title]')].map((e) => e.getAttribute('aria-label') || e.getAttribute('alt') || e.getAttribute('title')).join(' | ')
      return { old: ((text + ' | ' + labels + ' | ' + document.title).match(/\\bLux\\b[^|\\n]{0,25}/g) ?? []).filter((x) => !x.startsWith('Lux Test')), title: document.title }
    })()`)
    check(`${label} ${path}: no "Lux" in visible text, labels or tab title`, seen.old.length === 0, seen.old.slice(0, 5))
  }
  await load('/')
  await shot(`rebrand-${label}.jpg`)
  const logo = await ev(`(() => {
    const a = document.querySelector('header a[href="/"]')
    if (!a) return null
    const r = a.getBoundingClientRect(), svg = a.querySelector('svg,img')
    return { name: (a.getAttribute('aria-label') || a.innerText || svg?.getAttribute('alt') || '').trim(), w: r.width, h: r.height, top: r.top, hasGraphic: !!svg }
  })()`)
  check(`${label}: the header logo link is named ALLIO for screen readers`, logo?.name === 'ALLIO' || logo?.name?.startsWith('ALLIO'), logo)
  check(`${label}: the header logo is a drawing (the keyhole mark or wordmark), not typed text`, !!logo?.hasGraphic, logo)
  check(`${label}: the logo link is a comfortable tap target (44px tall or more)`, (logo?.h ?? 0) >= 44, logo)
  check(`${label}: the logo sits in the first screen`, (logo?.top ?? 999) < 120, logo)
  const tag = await ev(`document.body.innerText.includes('All in one. Privately yours.')`)
  check(`${label}: the tagline shows on the home page`, tag)
  const icons = await ev(`[...document.querySelectorAll('link[rel~="icon"],link[rel="apple-touch-icon"]')].map((l) => l.getAttribute('href'))`)
  check(`${label}: the page links its tab icon and Apple icon`, icons.some((h) => /icon|favicon/.test(h)) && icons.some((h) => /apple-icon/.test(h)), icons)
  const theme = await ev(`document.querySelector('meta[name="theme-color"]')?.content ?? null`)
  check(`${label}: the browser bar colour matches the brand ground`, !theme || /^#(f4f0e8|14130f)$/i.test(theme), theme)
  await ev(`window.scrollTo(0, innerHeight * 1.2)`); await sleep(5000)
  const chat = await ev(`(() => { const b = [...document.querySelectorAll('button,a')].find((e) => /chat with/i.test(e.getAttribute('aria-label') || e.innerText || '')); return b ? (b.getAttribute('aria-label') || b.innerText).trim() : null })()`)
  check(`${label}: the concierge button reads "Chat with ALLIO"`, chat === 'Chat with ALLIO', chat)
  const foot = await ev(`(() => { const f = document.querySelector('footer'); return f ? f.innerText : '' })()`)
  check(`${label}: the footer names ALLIO`, /ALLIO/.test(foot))
}

ws.close(); chrome.kill()
console.log(`${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
