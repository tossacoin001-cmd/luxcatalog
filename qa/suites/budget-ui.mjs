// The catalogue's budget filter in headless Chrome, desktop and phone (written
// before the build, 2026-10-24): From and To boxes that understand "500k" and
// "2b", quick "Up to" amounts, a clear button, a plain note about listings with
// no price, the budget carried in the address (shareable, survives a reload),
// kept when the category changes, and a helpful empty state.
import { spawn } from 'node:child_process'
import { writeFileSync, mkdirSync, mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import pg from 'pg'
import { refreshCatalog } from './_catalog.mjs'

const BASE = 'http://localhost:3300'
const OUT = process.env.OUT
mkdirSync(OUT, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let pass = 0, fail = 0
const check = (n, ok, x = '') => (ok ? (pass++, console.log(`  PASS ${n}`)) : (fail++, console.log(`  FAIL ${n} ${typeof x === 'string' ? x : JSON.stringify(x).slice(0, 300)}`)))
const db = new pg.Client({ connectionString: (process.env.TEST_DB_URL ?? 'postgres://postgres:postgres@localhost:55432/template1?sslmode=disable') }); await db.connect()
const q = (s, p) => db.query(s, p).then((r) => r.rows)
const stamp = Date.now()

console.log('Setup')
await q('delete from "RateLimit"')
const ins = async (title, category, sub, mode, price, display) => {
  await q(`insert into "Listing" (id,title,slug,category,description,price,"priceDisplay",location,country,images,specs,features,mode,subcategory,published,"updatedAt") values (gen_random_uuid(),$1,$2,$3,'A fine listing.',$4,$5,'Ikoyi, Lagos','Nigeria',ARRAY['https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=600'],'{}',ARRAY[]::text[],$6,$7,true,now())`, [title, `bg-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${stamp}`, category, price, display, mode, sub])
}
await ins('Bg Cheap Stay', 'real_estate', 'luxury_shortlets', 'booking', 150_000, '₦150,000')
await ins('Bg Mid Stay', 'real_estate', 'luxury_shortlets', 'booking', 400_000, '₦400,000')
await ins('Bg Rental', 'real_estate', 'for_rent', 'rent', 25_000_000, '₦25,000,000')
await ins('Bg Villa', 'real_estate', 'for_sale', 'sale', 450_000_000, '₦450,000,000')
await ins('Bg Estate', 'real_estate', 'for_sale', 'sale', 1_900_000_000, '₦1,900,000,000')
await ins('Bg Hire Car', 'supercar', 'car_rental', 'booking', 350_000, '₦350,000')
await ins('Bg Request Only', 'lifestyle', null, 'request', null, 'Price on request')
await refreshCatalog(BASE, q)
for (let i = 0; i < 40; i++) { const h = await (await fetch(BASE + '/catalog')).text(); if (h.includes('Bg Estate') && h.includes('Bg Request Only')) break; await sleep(1500) }

const chrome = spawn((process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'), ['--headless=new', '--remote-debugging-port=9351', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'bg-'))}`, '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' })
let t; for (let i = 0; i < 60; i++) { try { t = await (await fetch('http://127.0.0.1:9351/json')).json(); break } catch { await sleep(500) } }
const ws = new WebSocket(t.find((x) => x.type === 'page').webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r))
let id = 0; const pend = new Map()
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } }
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
const ev = async (x) => (await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true })).result?.result?.value
const shot = async (n) => { const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 60 }); writeFileSync(join(OUT, n), Buffer.from(r.result.data, 'base64')) }
await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable')
async function load(url) { await send('Page.navigate', { url: 'about:blank' }); await sleep(100); await send('Page.navigate', { url }); for (let i = 0; i < 200; i++) { await sleep(250); if ((await ev('document.readyState')) === 'complete') break } await sleep(1800) }
const waitFor = async (expr, ms = 8000) => { for (let i = 0; i < ms / 200; i++) { if (await ev(expr)) return true; await sleep(200) } return false }
const click = (sel) => ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el || el.disabled) return false; el.scrollIntoView({block:'center'}); el.click(); return true })()`)
const setVal = (sel, value) => ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return true })()`)
const fits = () => ev('document.documentElement.scrollWidth <= innerWidth + 1')
// The Bg listings on screen, by title.
const shown = () => ev(`[...document.querySelectorAll('a[href*="/catalog/"]')].map(a => a.innerText).join('|').match(/Bg [A-Za-z ]+?(?=\\n|\\||$)/g) ?? []`)
// Polled: cards fade in and out, and a busy page can take a moment.
const until = async (test) => { for (let i = 0; i < 25; i++) { if (await test()) return true; await sleep(200) } return false }
const has = (...names) => until(async () => { const s = await shown(); return names.every((n) => s.some((x) => x.trim().startsWith(n))) })
const lacks = (...names) => until(async () => { const s = await shown(); return names.every((n) => !s.some((x) => x.trim().startsWith(n))) })
const openFilters = async () => { if (await ev(`!!document.querySelector('[data-budget-min]') && document.querySelector('[data-budget-min]').getBoundingClientRect().width > 0`)) return; await ev(`[...document.querySelectorAll('button')].find(b => /^filters/i.test(b.innerText.trim()))?.click()`); await sleep(400) }
const applyBudget = async (min, max) => { await openFilters(); await setVal('[data-budget-min]', min); await setVal('[data-budget-max]', max); await click('[data-budget-apply]'); await sleep(500) }

for (const [vp, metrics] of [['desktop', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false }], ['phone', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }]]) {
  await send('Emulation.setDeviceMetricsOverride', metrics)
  console.log(`1. ${vp}: the controls`)
  await load(BASE + '/catalog')
  await openFilters()
  check(`${vp}: a Budget section with From and To boxes, both labelled`, await ev(`(() => { const l = (s) => { const i = document.querySelector(s); return !!i && (!!document.querySelector('label[for="' + i.id + '"]') || !!i.getAttribute('aria-label')) }; return l('[data-budget-min]') && l('[data-budget-max]') })()`))
  check(`${vp}: the boxes use 16px text (no zoom on phones) and are at least 44px tall`, await ev(`['[data-budget-min]', '[data-budget-max]'].every(s => { const i = document.querySelector(s); return parseFloat(getComputedStyle(i).fontSize) >= 16 && i.getBoundingClientRect().height >= 44 })`))
  check(`${vp}: the naira sign is shown, so nobody types dollars`, await ev(`/₦/.test(document.querySelector('[data-budget]')?.innerText ?? '')`))
  check(`${vp}: 5 to 7 quick "Up to" amounts, each 44px tall`, await ev(`(() => { const c = [...document.querySelectorAll('[data-budget-chip]')]; return c.length >= 5 && c.length <= 7 && c.every(b => /^Up to ₦/.test(b.innerText.trim()) && b.getBoundingClientRect().height >= 44) })()`))
  check(`${vp}: with no budget the Clear button is not shown`, await ev(`!document.querySelector('[data-budget-clear]')`))
  check(`${vp}: everything is listed to begin with`, await has('Bg Cheap Stay', 'Bg Mid Stay', 'Bg Rental', 'Bg Villa', 'Bg Estate', 'Bg Hire Car', 'Bg Request Only'), await shown())
  await shot(`${vp}-budget-controls.jpg`)

  console.log(`2. ${vp}: setting a budget`)
  await applyBudget('', '500k')
  check(`${vp}: "500k" as the top shows only what costs ₦500,000 or less`, await has('Bg Cheap Stay', 'Bg Mid Stay', 'Bg Hire Car') && await lacks('Bg Rental', 'Bg Villa', 'Bg Estate'), await shown())
  check(`${vp}: a listing with no price is hidden while a budget is set, and the page says so`, await lacks('Bg Request Only') && await ev(`/price on request|no price/i.test(document.querySelector('[data-budget-note]')?.innerText ?? '')`))
  check(`${vp}: the count follows`, await ev(`(() => { const n = document.querySelectorAll('a[href*="/catalog/"] h3').length; const t = document.querySelector('[aria-live="polite"]')?.innerText ?? ''; return n > 0 && new RegExp('^' + n + ' asset').test(t) })()`))
  check(`${vp}: the budget in force is written out, and the Clear button appears`, await ev(`/up to ₦500k/i.test(document.querySelector('[data-budget-summary]')?.innerText ?? '') && !!document.querySelector('[data-budget-clear]')`))
  check(`${vp}: the address carries it (?max=500000)`, await ev(`location.search.includes('max=500000')`), await ev('location.search'))
  await applyBudget('400k', '30m')
  check(`${vp}: a range includes both edges (₦400,000 and up to ₦30m)`, await has('Bg Mid Stay', 'Bg Rental') && await lacks('Bg Cheap Stay', 'Bg Villa', 'Bg Estate', 'Bg Hire Car'), await shown())
  check(`${vp}: the address carries the range`, await ev(`location.search.includes('min=400000') && location.search.includes('max=30000000')`), await ev('location.search'))
  await applyBudget('2b', '1b')
  check(`${vp}: a backwards range is read the right way round (₦1b to ₦2b)`, await has('Bg Estate') && await lacks('Bg Villa', 'Bg Rental'), await shown())

  console.log(`3. ${vp}: quick amounts, typing styles and bad input`)
  await openFilters(); await click('[data-budget-clear]'); await sleep(400)
  await openFilters()
  check(`${vp}: "Up to ₦1m" fills the To box and filters`, (await ev(`(() => { const b = [...document.querySelectorAll('[data-budget-chip]')].find(x => /1m$/.test(x.innerText.trim())); b?.click(); return !!b })()`)) && await waitFor(`location.search.includes('max=1000000')`, 4000) && (await sleep(900), await has('Bg Cheap Stay', 'Bg Mid Stay', 'Bg Hire Car')) && await lacks('Bg Rental'), await shown())
  check(`${vp}: the To box shows what was chosen`, await ev(`/1m|1,000,000/.test(document.querySelector('[data-budget-max]').value)`))
  await applyBudget('', '₦25,000,000')
  check(`${vp}: "₦25,000,000" with the sign and commas is understood`, await has('Bg Rental', 'Bg Mid Stay') && await lacks('Bg Villa'), await shown())
  await applyBudget('', '2 billion')
  check(`${vp}: "2 billion" in words is understood`, await has('Bg Estate', 'Bg Villa'), await shown())
  const before = await shown()
  await applyBudget('', 'abc')
  check(`${vp}: a bad amount is explained next to the box and nothing changes`, await ev(`/amount/i.test(document.querySelector('[data-budget-error]')?.innerText ?? '')`) && JSON.stringify(await shown()) === JSON.stringify(before))
  await applyBudget('', '$500')
  check(`${vp}: a dollar amount is explained (naira only), nothing guessed`, await ev(`/naira|₦/i.test(document.querySelector('[data-budget-error]')?.innerText ?? '')`))

  console.log(`4. ${vp}: it travels, and it survives the other filters`)
  await load(BASE + '/catalog?min=400000&max=30000000')
  check(`${vp}: opening a link with a budget in it applies it`, await has('Bg Mid Stay', 'Bg Rental') && await lacks('Bg Cheap Stay', 'Bg Villa'), await shown())
  await openFilters()
  check(`${vp}: and fills the boxes`, await ev(`/400k|400,000/.test(document.querySelector('[data-budget-min]').value) && /30m|30,000,000/.test(document.querySelector('[data-budget-max]').value)`))
  await load(BASE + '/catalog?max=abc&min=-5')
  check(`${vp}: junk in the link is ignored and everything shows`, await has('Bg Cheap Stay', 'Bg Estate') && !(await ev(`!!document.querySelector('[data-budget-clear]')`)))
  await load(BASE + '/catalog?max=1000000')
  check(`${vp}: a reload keeps the budget`, await has('Bg Cheap Stay') && await lacks('Bg Estate'))
  await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.innerText.trim() === 'Supercars'); b?.click() })()`); await sleep(500)
  check(`${vp}: changing the category keeps the budget (cars up to ₦1m: the hire car only)`, await has('Bg Hire Car') && await lacks('Bg Cheap Stay', 'Bg Estate') && await ev(`location.search.includes('max=1000000')`))
  if (vp === 'phone') check(`${vp}: the Filters button says a filter is on`, await ev(`/filters \\(\\d\\)/i.test([...document.querySelectorAll('button')].find(b => /^filters/i.test(b.innerText.trim()))?.innerText ?? '')`))
  await openFilters()
  check(`${vp}: "Clear all filters" also clears the budget`, (await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => /clear all filters/i.test(x.innerText)); b?.click(); return !!b })()`)) && await waitFor(`!location.search.includes('max=')`, 4000) && await has('Bg Estate', 'Bg Request Only'))

  console.log(`5. ${vp}: nothing fits`)
  await applyBudget('', '1k')
  check(`${vp}: the empty state talks about the budget and offers to clear it`, await ev(`/budget/i.test(document.body.innerText.split('No assets match')[1]?.slice(0, 300) ?? '') && !!document.querySelector('[data-budget-clear]')`))
  check(`${vp}: it fits the screen`, await fits())
  await shot(`${vp}-budget-empty.jpg`)
  await openFilters(); await click('[data-budget-clear]'); await sleep(400)
  check(`${vp}: clearing brings everything back, price-on-request included`, await has('Bg Request Only', 'Bg Estate'))
  await applyBudget('', '30m'); await ev(`(() => { const s = document.querySelector('select[aria-label="Sort listings"]'); const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; set.call(s, 'price_desc'); s.dispatchEvent(new Event('change', { bubbles: true })) })()`); await sleep(500)
  check(`${vp}: sorting still works inside a budget (dearest first)`, await ev(`(() => { const t = [...document.querySelectorAll('a[href*="/catalog/"]')].map(a => a.innerText).filter(x => /^Bg /m.test(x)); const i = (n) => t.findIndex(x => x.includes(n)); return i('Bg Rental') >= 0 && i('Bg Rental') < i('Bg Mid Stay') && i('Bg Mid Stay') < i('Bg Cheap Stay') })()`))
  check(`${vp}: no stray sideways scroll with a budget set`, await fits())
}

console.log('6. The same budget on a category page (Real Estate)')
for (let i = 0; i < 40; i++) { const h = await (await fetch(BASE + '/catalog/real-estate')).text(); if (h.includes('Bg Estate')) break; await sleep(1500) }
for (const [vp, metrics] of [['desktop', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false }], ['phone', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }]]) {
  await send('Emulation.setDeviceMetricsOverride', metrics)
  await load(BASE + '/catalog/real-estate')
  const openBudget = async () => { if (!(await ev(`!!document.querySelector('[data-budget-min]') && document.querySelector('[data-budget-min]').getBoundingClientRect().width > 0`))) { await click('[data-budget-toggle]'); await sleep(400) } }
  check(`${vp}: there is a Budget button above the listings, at least 44px, that opens the panel`, await ev(`(() => { const b = document.querySelector('[data-budget-toggle]'); return !!b && b.getBoundingClientRect().height >= 44 && b.getAttribute('aria-expanded') === 'false' })()`) && (await click('[data-budget-toggle]')) && await waitFor(`!!document.querySelector('[data-budget-min]') && document.querySelector('[data-budget-min]').getBoundingClientRect().width > 0`, 3000))
  check(`${vp}: the same From, To, quick amounts and Apply are there`, await ev(`!!document.querySelector('[data-budget-max]') && !!document.querySelector('[data-budget-apply]') && document.querySelectorAll('[data-budget-chip]').length >= 5`))
  await setVal('[data-budget-max]', '30m'); await click('[data-budget-apply]'); await sleep(700)
  check(`${vp}: "30m" keeps the cheap stays and the rental and drops the sale villas`, await has('Bg Cheap Stay', 'Bg Mid Stay', 'Bg Rental') && await lacks('Bg Villa', 'Bg Estate', 'Bg Hire Car'), await shown())
  check(`${vp}: the address carries it, beside any other parameters`, await ev(`location.search.includes('max=30000000')`), await ev('location.search'))
  // Any leftover listing from other suites could fit a small budget, so use the smallest one allowed.
  await setVal('[data-budget-max]', '1k'); await click('[data-budget-apply]'); await sleep(700)
  await ev(`[...document.querySelectorAll('[data-view-tabs] a')].find(a => /for sale/i.test(a.innerText))?.click()`); await sleep(900)
  check(`${vp}: tapping the "For Sale" tab keeps the budget (nothing for sale costs ₦1,000 or less)`, await ev(`location.search.includes('view=for_sale') && location.search.includes('max=1000')`) && await lacks('Bg Villa', 'Bg Estate'), await ev('location.search'))
  check(`${vp}: and says so plainly, with a way to clear the budget`, await ev(`/Nothing fits that budget/.test(document.body.innerText) && !!document.querySelector('[data-budget-clear]')`))
  await openBudget(); await setVal('[data-budget-max]', '2b'); await click('[data-budget-apply]'); await sleep(700)
  check(`${vp}: ₦2b on the For Sale tab shows both sale listings`, await has('Bg Villa', 'Bg Estate') && await lacks('Bg Rental'), await shown())
  await load(BASE + '/catalog/real-estate?view=for_sale&max=500000000')
  check(`${vp}: a link with a view and a budget opens on both (the ₦450m villa, not the ₦1.9b estate)`, await has('Bg Villa') && await lacks('Bg Estate', 'Bg Rental'), await shown())
  check(`${vp}: the panel opens by itself when a budget is set`, await ev(`document.querySelector('[data-budget-toggle]').getAttribute('aria-expanded') === 'true' && document.querySelector('[data-budget-max]').getBoundingClientRect().width > 0`))
  check(`${vp}: no sideways scroll`, await fits())
  await shot(`${vp}-budget-category.jpg`)
  await openBudget(); await click('[data-budget-clear]'); await sleep(700)
  check(`${vp}: clearing brings the view's listings back`, await has('Bg Villa', 'Bg Estate') && await ev(`location.search.includes('view=for_sale') && !location.search.includes('max=')`), await ev('location.search'))
}

await q(`delete from "Listing" where slug like $1`, [`bg-%-${stamp}`])
console.log(`\n${pass} passed, ${fail} failed`)
await db.end(); ws.close(); chrome.kill()
process.exit(fail ? 1 : 0)
