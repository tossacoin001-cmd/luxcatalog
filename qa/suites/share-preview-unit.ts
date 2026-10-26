// Link previews: the pure rules (which image addresses may be fetched for a
// preview, the preview words for a listing, the preview image addresses).
// Written before the build (2026-10-24). Run: npx tsx qa/suites/share-preview-unit.ts
import { ogSourceAllowed, listingPreviewText, OG, ogCategoryKey } from '../../src/lib/og'

let pass = 0, fail = 0
const check = (n: string, ok: boolean, x: unknown = '') => (ok ? (pass++, console.log(`  PASS ${n}`)) : (fail++, console.log(`  FAIL ${n} ${typeof x === 'string' ? x : JSON.stringify(x)}`)))

console.log('1. Which picture addresses the preview may fetch (so nobody can aim it at our own network)')
const A = ogSourceAllowed
check('photos from Unsplash are allowed', A('https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=1200'))
check('photos from our Vercel Blob storage are allowed', A('https://8svg6cqmakezldsd.public.blob.vercel-storage.com/listings/IMG-1.jpg') && A('https://abc123.public.blob.vercel-storage.com/x.png'))
check('plain http is refused', !A('http://images.unsplash.com/photo-1.jpg'))
check('local and private addresses are refused', ['https://localhost/x.jpg', 'https://127.0.0.1/x.jpg', 'https://10.0.0.5/x.jpg', 'https://192.168.1.2/x.jpg', 'https://169.254.169.254/latest/meta-data', 'https://[::1]/x.jpg', 'https://0.0.0.0/x.jpg'].every((u) => !A(u)))
check('other schemes are refused', ['file:///etc/hosts', 'ftp://images.unsplash.com/x.jpg', 'data:image/png;base64,AAAA', 'javascript:alert(1)'].every((u) => !A(u)))
check('other websites are refused', ['https://evil.example/x.jpg', 'https://example.com/x.jpg'].every((u) => !A(u)))
check('lookalike hosts are refused', ['https://images.unsplash.com.evil.example/x.jpg', 'https://evil.images.unsplash.com.test/x.jpg', 'https://unsplash.com.evil.example/x.jpg', 'https://public.blob.vercel-storage.com.evil.example/x.jpg'].every((u) => !A(u)))
check('a web address with a password in it is refused', !A('https://user:pass@images.unsplash.com/x.jpg'))
check('an unusual port is refused', !A('https://images.unsplash.com:8443/x.jpg'))
check('nonsense, empty and non-text are refused', !A('') && !A('not a url') && !A(undefined as never) && !A(null as never) && !A(42 as never))
check('a very long address is refused', !A('https://images.unsplash.com/' + 'a'.repeat(3000)))

console.log('2. The preview words for a listing')
const t = listingPreviewText({ title: 'Banana Island Villa', priceDisplay: '₦1,900,000,000', price: 1_900_000_000, location: 'Banana Island, Lagos', description: 'A seven-bedroom waterfront villa with a private jetty.', mode: 'sale' })
check('the title is the listing name', t.title === 'Banana Island Villa | Lux Catalog', t)
check('the description leads with the price and the place, then says what it is', /^₦1,900,000,000 · Banana Island, Lagos\. A seven-bedroom waterfront villa/.test(t.description), t.description)
check('it stays short enough for every app (under 200 characters)', t.description.length <= 200, t.description.length)
const long = listingPreviewText({ title: 'X', priceDisplay: '₦1', price: 1, location: 'Lagos', description: 'word '.repeat(200), mode: 'sale' })
check('a long description is cut at a word, not mid-word, with an ellipsis', long.description.length <= 200 && /…$/.test(long.description) && !/\bwor…$/.test(long.description), long.description.slice(-30))
const nop = listingPreviewText({ title: 'Penthouse', priceDisplay: 'Price on request', price: null, location: 'Ikoyi, Lagos', description: 'Private.', mode: 'request' })
check('price on request is said plainly', /^Price on request · Ikoyi, Lagos\./.test(nop.description), nop.description)
const night = listingPreviewText({ title: 'Loft', priceDisplay: '₦300,000', price: 300_000, location: 'Lekki, Lagos', description: 'Bright loft.', mode: 'booking', priceNote: 'per night' })
check('a nightly price keeps its unit', /^₦300,000 per night · Lekki, Lagos\./.test(night.description), night.description)
check('markup and line breaks in the description never reach the preview', !/[<>\n]/.test(listingPreviewText({ title: 'A', priceDisplay: '₦1', price: 1, location: 'L', description: '<b>bold</b>\nnew line', mode: 'sale' }).description))
check('a listing with no description still has a sensible one', listingPreviewText({ title: 'A', priceDisplay: '₦1', price: 1, location: 'Lagos', description: '', mode: 'sale' }).description.length > 10)

console.log('3. Preview image addresses')
check('the home image', OG.home === '/og/home')
check('a category image uses the category address key', OG.category('real-estate') === '/og/category/real-estate')
check('a listing image uses its slug, safely written', OG.listing('banana-villa') === '/og/listing/banana-villa' && OG.listing('a b/c') === '/og/listing/a%20b%2Fc')
check('the size every platform expects', OG.width === 1200 && OG.height === 630)
check('the file-size ceiling is kept well under what WhatsApp accepts', OG.maxBytes <= 300_000)
check('category keys map from the address, and unknown ones are refused', ogCategoryKey('real-estate') === 'real_estate' && ogCategoryKey('executive-services') === 'executive_services' && ogCategoryKey('nope') === null && ogCategoryKey('../x') === null)

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
