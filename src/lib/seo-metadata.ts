import type { Metadata } from 'next'
import { SITE } from '@/lib/seo'
import { OG } from '@/lib/og'

// One way to describe a page to search engines and link previews, so every
// page gets a canonical address, a preview image and matching Open Graph and
// Twitter text. `title` is the page's own words; the brand is added here (the
// preview title must carry it, since Next only adds it to the browser title).
// `image` picks the preview picture (a collection or a listing); without it
// the home picture is used. `previewDescription` lets a page say something
// different in a shared link than it says to search engines.
export function pageMeta(opts: {
  title: string
  description: string
  path: string
  fullTitle?: string
  image?: { path: string; alt: string }
  previewTitle?: string
  previewDescription?: string
}): Metadata {
  const shown = opts.previewTitle ?? opts.fullTitle ?? `${opts.title} | ${SITE.name}`
  const about = opts.previewDescription ?? opts.description
  const image = opts.image ?? { path: OG.home, alt: `${SITE.name}: luxury in ${SITE.city}` }
  return {
    ...(opts.fullTitle ? { title: { absolute: opts.fullTitle } } : { title: opts.title }),
    description: opts.description,
    alternates: { canonical: opts.path },
    openGraph: {
      type: 'website',
      siteName: SITE.name,
      locale: SITE.locale,
      title: shown,
      description: about,
      url: opts.path,
      images: [{ url: image.path, width: OG.width, height: OG.height, alt: image.alt, type: 'image/jpeg' }],
    },
    twitter: { card: 'summary_large_image', title: shown, description: about, images: [{ url: image.path, alt: image.alt }] },
  }
}
