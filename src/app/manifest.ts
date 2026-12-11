import type { MetadataRoute } from 'next'
import { BRAND } from '@/lib/brand'

// What a phone or computer reads when someone installs ALLIO from the website
// (the Get the app page explains how). The fixed id keeps an installed app the
// same app through updates; screenshots give Android its full install sheet.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: BRAND.name,
    short_name: BRAND.name,
    description: `${BRAND.tagline} Homes, stays, cars, yachts and security in Lagos, arranged by one private team.`,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#f4f0e8',
    theme_color: '#f4f0e8',
    categories: ['travel', 'lifestyle', 'shopping'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    screenshots: [
      { src: '/screenshots/home-narrow.png', sizes: '780x1688', type: 'image/png', form_factor: 'narrow', label: 'ALLIO home on a phone' },
      { src: '/screenshots/home-wide.png', sizes: '1920x1080', type: 'image/png', form_factor: 'wide', label: 'ALLIO home on a computer' },
    ],
    shortcuts: [
      { name: 'Browse the catalogue', short_name: 'Catalogue', url: '/catalog', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Chat with ALLIO', short_name: 'Chat', url: '/?chat=1', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
    ],
  }
}
