import sharp from 'sharp'
import { categoryImages } from '@/lib/utils'
import { OG, ogSourceAllowed } from '@/lib/og'

// The picture shown when a link is shared: a real photograph, cropped to the
// shape every app expects (1200 by 630), saved as a JPEG small enough for
// WhatsApp, with a small Lux Catalog mark in the corner. Pure sharp: no fonts
// are needed, so it looks the same everywhere.

const HOME_PHOTO = 'https://images.unsplash.com/photo-1613977257363-707ba9348227?w=1600&q=80'
const MAX_SOURCE_BYTES = 15 * 1024 * 1024

// Larger copies of the category photos the site already uses.
export function categoryPhoto(category: string): string {
  const u = categoryImages[category]
  return u ? u.replace(/w=\d+/, 'w=1600') : HOME_PHOTO
}
export const homePhoto = () => HOME_PHOTO

// A square mark, drawn with shapes only: ink, an ivory "L" and a brass point.
const MARK = (px: number) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 64 64"><rect width="64" height="64" fill="#14130f"/><path d="M17 12h10v32h21v10H17z" fill="#f4f0e8"/><rect x="44" y="12" width="7" height="7" fill="#c9a867" transform="rotate(45 47.5 15.5)"/></svg>`,
  )

async function fetchPhoto(url: string): Promise<Buffer | null> {
  if (!ogSourceAllowed(url)) return null
  try {
    // No redirects: a redirect could lead somewhere the address check never saw.
    const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(5000), headers: { accept: 'image/*' } })
    if (!res.ok || !/^image\//.test(res.headers.get('content-type') ?? '')) return null
    const len = Number(res.headers.get('content-length') ?? 0)
    if (len > MAX_SOURCE_BYTES) return null
    const buf = Buffer.from(await res.arrayBuffer())
    return buf.length > 0 && buf.length <= MAX_SOURCE_BYTES ? buf : null
  } catch {
    return null
  }
}

async function frame(input: Buffer): Promise<Buffer> {
  const base = sharp(input, { failOn: 'none', limitInputPixels: 60_000_000 })
    .rotate()
    .flatten({ background: '#14130f' })
    .resize(OG.width, OG.height, { fit: 'cover', position: 'centre' })
  const marked = await base.composite([{ input: MARK(64), left: OG.width - 64 - 28, top: OG.height - 64 - 28 }]).toBuffer()
  // Step the quality down until it is comfortably under the size apps accept.
  for (const quality of [82, 74, 66, 58, 50, 42]) {
    const out = await sharp(marked).jpeg({ quality, mozjpeg: true, progressive: true }).toBuffer()
    if (out.length <= OG.maxBytes - 20_000) return out
  }
  return sharp(marked).jpeg({ quality: 36, mozjpeg: true }).toBuffer()
}

// Last resort when no photo can be fetched: the house colour with the mark.
async function brandCard(): Promise<Buffer> {
  const bg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${OG.width}" height="${OG.height}"><rect width="100%" height="100%" fill="#f4f0e8"/><rect x="540" y="165" width="120" height="120" fill="#14130f"/><path d="M570 190h14v50h38v14h-52z" fill="#f4f0e8"/><rect x="200" y="400" width="800" height="2" fill="#c9a867"/></svg>`)
  return sharp(bg).jpeg({ quality: 82 }).toBuffer()
}

// A small memory so the same link shared twice in a row is instant on a warm server.
const recent = new Map<string, { at: number; body: Buffer }>()
const KEEP_MS = 30 * 60_000

// Try each photo in turn; the first that works is used.
export async function previewFrom(...urls: (string | null | undefined)[]): Promise<Buffer> {
  const key = urls.filter(Boolean).join('|')
  const hit = recent.get(key)
  if (hit && Date.now() - hit.at < KEEP_MS) return hit.body
  const body = await buildPreview(urls)
  // Only a real photo is remembered; the plain card (a failure) is tried again next time.
  if (!isBrandCard(body)) {
    if (recent.size >= 40) recent.delete(recent.keys().next().value as string)
    recent.set(key, { at: Date.now(), body })
  }
  return body
}

const CARD_MARK = Symbol('card')
const isBrandCard = (b: Buffer) => (b as Buffer & { [CARD_MARK]?: boolean })[CARD_MARK] === true

async function buildPreview(urls: (string | null | undefined)[]): Promise<Buffer> {
  for (const u of urls) {
    if (!u) continue
    const photo = await fetchPhoto(u)
    if (!photo) continue
    try {
      return await frame(photo)
    } catch {
      // Not a picture we can read: try the next one.
    }
  }
  const card = (await brandCard()) as Buffer & { [CARD_MARK]?: boolean }
  card[CARD_MARK] = true
  return card
}

export function previewResponse(body: Buffer): Response {
  return new Response(new Uint8Array(body), {
    headers: {
      'content-type': 'image/jpeg',
      'content-length': String(body.length),
      // Apps and the edge may keep it; a changed photo shows up within a day.
      'cache-control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800',
      'x-content-type-options': 'nosniff',
    },
  })
}
