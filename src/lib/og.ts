// Link previews: what an app shows when someone shares a Lux Catalog link.
// Pure rules only (addresses, safe picture sources, the words for a listing),
// so the page, the picture routes and the tests agree.
import { categoryHrefs } from '@/lib/utils'
import { SITE } from '@/lib/seo'

export const OG = {
  width: 1200,
  height: 630,
  // WhatsApp and a few others quietly drop larger pictures.
  maxBytes: 300_000,
  home: '/og/home',
  category: (urlKey: string) => `/og/category/${urlKey}`,
  listing: (slug: string) => `/og/listing/${encodeURIComponent(slug)}`,
} as const

// "real-estate" (the address) -> "real_estate" (the category), or null.
export function ogCategoryKey(urlKey: string): string | null {
  if (typeof urlKey !== 'string' || !/^[a-z-]{2,40}$/.test(urlKey)) return null
  const hit = Object.entries(categoryHrefs).find(([, href]) => href === `/catalog/${urlKey}`)
  return hit ? hit[0] : null
}

// Which picture addresses a preview may fetch. The preview route downloads the
// listing's photo on the server, so it must never be aimable at a private
// address, a file, or any site we do not use for photos.
export function ogSourceAllowed(input: unknown): boolean {
  if (typeof input !== 'string' || input.length === 0 || input.length > 2048) return false
  let u: URL
  try {
    u = new URL(input)
  } catch {
    return false
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return false
  const h = u.hostname.toLowerCase()
  if (h === 'images.unsplash.com') return true
  // <anything>.public.blob.vercel-storage.com and <project>.supabase.co (the hosts our photos live on)
  return /^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/.test(h) || /^[a-z0-9-]+\.supabase\.co$/.test(h)
}

const clean = (s: string) => s.replace(/<[^>]*>/g, ' ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim()

function cut(s: string, max: number): string {
  if (s.length <= max) return s
  const room = s.slice(0, max - 1)
  const at = room.lastIndexOf(' ')
  return `${(at > max * 0.6 ? room.slice(0, at) : room).replace(/[\s.,;:-]+$/, '')}…`
}

// The words under the picture: the name, then the price and the place, then
// what it is. Short enough for every app.
export function listingPreviewText(l: { title: string; priceDisplay?: string | null; price?: number | null; location: string; description: string; mode?: string; priceNote?: string }): { title: string; description: string } {
  const price = l.price ? (l.priceDisplay || '').trim() || 'Price on request' : (l.priceDisplay || '').trim() || 'Price on request'
  const unit = l.price && l.priceNote ? ` ${l.priceNote}` : ''
  const place = clean(l.location).split(',').map((x) => x.trim()).filter(Boolean).slice(0, 2).join(', ')
  const lead = `${price}${unit}${place ? ` · ${place}` : ''}.`
  const about = clean(l.description) || 'See the price, check the dates, then book or enquire on Lux Catalog.'
  return { title: `${clean(l.title)} | ${SITE.name}`, description: cut(`${lead} ${about}`, 200) }
}
