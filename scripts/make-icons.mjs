// Draws the Lux Catalog icon set from one tiny design: an ink square, a bold
// ivory "L" and a brass point. Shapes only (no fonts), so it is crisp at 16
// pixels and identical everywhere.   node scripts/make-icons.mjs
import { mkdirSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'

const INK = '#14130f', IVORY = '#f4f0e8', BRASS = '#c9a867'

// `inset` shrinks the mark toward the middle (for icons Android may crop).
function svg(size, inset = 0) {
  const s = 1 - inset * 2
  const t = `translate(${32 - 32 * s} ${32 - 32 * s}) scale(${s})`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64"><rect width="64" height="64" fill="${INK}"/><g transform="${t}"><path d="M17 12h10v32h21v10H17z" fill="${IVORY}"/><rect x="44" y="12" width="7" height="7" fill="${BRASS}" transform="rotate(45 47.5 15.5)"/></g></svg>`
}

const png = (size, inset = 0) => sharp(Buffer.from(svg(size, inset)), { density: 600 }).resize(size, size).flatten({ background: INK }).png({ compressionLevel: 9, palette: true, colors: 8 }).toBuffer()

// An icon file holding several PNG pictures (modern browsers read PNG inside ICO).
function ico(pictures) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(pictures.length, 4)
  let offset = 6 + pictures.length * 16
  const entries = pictures.map(({ size, data }) => {
    const e = Buffer.alloc(16)
    e[0] = size >= 256 ? 0 : size; e[1] = size >= 256 ? 0 : size
    e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6)
    e.writeUInt32LE(data.length, 8); e.writeUInt32LE(offset, 12)
    offset += data.length
    return e
  })
  return Buffer.concat([header, ...entries, ...pictures.map((p) => p.data)])
}

mkdirSync('public/icons', { recursive: true })
writeFileSync('src/app/icon.svg', svg(64).replace(' width="64" height="64"', '') + '\n')
// The pictures inside an .ico must be full RGBA PNGs (the build refuses palette ones).
const rgba = (size) => sharp(Buffer.from(svg(size)), { density: 600 }).resize(size, size).ensureAlpha().png({ compressionLevel: 9 }).toBuffer()
writeFileSync('src/app/favicon.ico', ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await rgba(size) })))))
writeFileSync('src/app/apple-icon.png', await png(180))
writeFileSync('public/icons/icon-192.png', await png(192))
writeFileSync('public/icons/icon-512.png', await png(512))
writeFileSync('public/icons/icon-maskable-512.png', await png(512, 0.1))
console.log('Icons written.')
