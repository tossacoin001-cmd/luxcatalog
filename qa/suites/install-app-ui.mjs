// Getting the ALLIO app from the website, as Chrome sees it (T-029): Chrome
// itself says the site can be installed, the service worker takes control, a
// page never visited still opens offline (the offline page), and the Get the
// app page shows the right steps for iPhone and Android and a working Install
// button. Written before the build.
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

const chrome = spawn(process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=9383', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'ia-'))}`, '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' })
let t; for (let i = 0; i < 60; i++) { try { t = await (await fetch('http://127.0.0.1:9383/json')).json(); break } catch { await sleep(500) } }
const ws = new WebSocket(t.find((x) => x.type === 'page').webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r))
let id = 0; const pend = new Map()
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } }
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
const ev = async (x) => (await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true })).result?.result?.value
const shot = async (n) => writeFileSync(join(OUT, n), Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 60 })).result.data, 'base64'))
await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable')
const size = (width, height = 900) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 })
async function load(path) { await send('Page.navigate', { url: BASE + path }); for (let i = 0; i < 200; i++) { await sleep(250); if ((await ev('document.readyState')) === 'complete') break } await sleep(1500) }

console.log('1. Chrome can install the site')
await size(1280)
await load('/')
for (let i = 0; i < 40 && !(await ev('navigator.serviceWorker?.controller ? true : false')); i++) { if (i === 8) await load('/'); await sleep(500) }
const errs = (await send('Page.getInstallabilityErrors')).result?.installabilityErrors ?? ['(no answer)']
check('Chrome reports no reason the site cannot be installed', errs.length === 0, errs)
const manifest = (await send('Page.getAppManifest')).result ?? {}
check('Chrome read the manifest without errors', (manifest.errors ?? []).length === 0 && /ALLIO/.test(manifest.data ?? ''), manifest.errors)
check('the service worker is registered for the whole site', await ev(`navigator.serviceWorker.getRegistration('/').then((r) => !!r && r.scope === location.origin + '/')`))
check('the service worker controls the page', await ev('!!navigator.serviceWorker.controller'))

// The page's offline switch does not reach the service worker's own network,
// so the worker is switched through the browser connection as well.
async function workerOffline(offline) {
  const info = await (await fetch('http://127.0.0.1:9383/json/version')).json()
  const bws = new WebSocket(info.webSocketDebuggerUrl); await new Promise((r) => (bws.onopen = r))
  let n = 0; const waiting = new Map()
  bws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id) } }
  const call = (method, params = {}, sessionId) => new Promise((r) => { const i = ++n; waiting.set(i, r); bws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })) })
  const targets = (await call('Target.getTargets')).result.targetInfos
  const sw = targets.find((x) => x.type === 'service_worker' && /\/sw\.js$/.test(x.url))
  if (!sw) { bws.close(); return false }
  const { sessionId } = (await call('Target.attachToTarget', { targetId: sw.targetId, flatten: true })).result
  await call('Network.enable', {}, sessionId)
  await call('Network.emulateNetworkConditions', { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }, sessionId)
  if (offline) globalThis.__swBws = bws; else bws.close()
  return true
}

console.log('2. Offline')
check('the service worker is reachable for the offline test', await workerOffline(true))
await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
await load('/catalog/never-visited-' + Date.now())
const offText = await ev('document.body.innerText')
check('a page never visited opens the offline page, not the browser error', /offline|connection/i.test(offText ?? '') && /ALLIO/.test(offText ?? ''), (offText ?? '').slice(0, 120))
await shot('install-offline.jpg')
await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
await workerOffline(false); globalThis.__swBws?.close()

console.log('3. Get the app page')
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'
await size(390, 844)
await send('Emulation.setUserAgentOverride', { userAgent: IPHONE, platform: 'iPhone' })
await load('/app')
const ios = await ev(`(() => { const s = document.querySelector('[data-platform="ios"]'); const r = s?.getBoundingClientRect(); return { shown: !!s && r.height > 0, first: [...document.querySelectorAll('[data-platform]')].find((e) => e.getBoundingClientRect().height > 0)?.dataset.platform, text: s?.innerText ?? '' } })()`)
check('on an iPhone the iPhone steps come first', ios.first === 'ios', ios.first)
check('the iPhone steps name Share and Add to Home Screen', /Share/.test(ios.text) && /Add to Home Screen/.test(ios.text), ios.text.slice(0, 160))
await shot('install-iphone.jpg')
await send('Emulation.setUserAgentOverride', { userAgent: ANDROID, platform: 'Linux armv8l' })
await load('/app')
const first = await ev(`[...document.querySelectorAll('[data-platform]')].find((e) => e.getBoundingClientRect().height > 0)?.dataset.platform`)
check('on Android the Android steps come first', first === 'android', first)
// Chrome offers installing through beforeinstallprompt; fire one and check the button uses it.
const btn = await ev(`(async () => {
  let prompted = false
  const e = new Event('beforeinstallprompt', { cancelable: true })
  e.prompt = () => { prompted = true; return Promise.resolve() }
  e.userChoice = Promise.resolve({ outcome: 'accepted' })
  window.dispatchEvent(e)
  await new Promise((r) => setTimeout(r, 400))
  const b = [...document.querySelectorAll('button')].find((x) => /install/i.test(x.innerText))
  if (!b) return { found: false }
  const r = b.getBoundingClientRect()
  b.click(); await new Promise((r) => setTimeout(r, 400))
  return { found: true, h: r.height, prompted }
})()`)
check('an Install button appears when Chrome offers installing', btn.found, btn)
check('the Install button is a comfortable tap target (44px or more)', (btn.h ?? 0) >= 44, btn)
check('pressing Install opens Chrome\'s own install prompt', btn.prompted, btn)
await shot('install-android.jpg')
await send('Emulation.setUserAgentOverride', { userAgent: '' })
await size(1280)
await load('/')
check('the footer has a Get the app link', await ev(`!![...document.querySelectorAll('footer a')].find((a) => a.getAttribute('href') === '/app')`))

ws.close(); chrome.kill()
console.log(`${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
