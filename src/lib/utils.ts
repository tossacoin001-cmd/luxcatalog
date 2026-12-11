import { BRAND } from '@/lib/brand'
import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// The stored NEXT_PUBLIC_APP_URL value has a stray leading byte-order-mark
// (likely pasted from a Windows editor), which was silently corrupting every
// URL built from it, including Paystack checkout return URLs. Stripping it
// here guards every call site without needing to touch the env var itself.
const BOM = String.fromCharCode(0xfeff)

export function getAppUrl(fallback: string = BRAND.url): string {
  // A preview deployment (before the real domain is connected) uses its own
  // address, so its links, canonical tags and payment returns stay on the preview.
  const env = process.env.NEXT_PUBLIC_VERCEL_ENV || process.env.VERCEL_ENV
  const host = process.env.NEXT_PUBLIC_VERCEL_URL || process.env.VERCEL_URL
  const preview = env === 'preview' && host ? `https://${host}` : ''
  const raw = process.env.NEXT_PUBLIC_APP_URL || preview || fallback
  return (raw.startsWith(BOM) ? raw.slice(1) : raw).trim()
}

// Listing prices are stored in NGN (the source of truth). This formats for
// display in whichever currency the visitor has toggled to, converting via
// the cached FxRate when USD is selected. Falls back to priceDisplay (e.g.
// "Price On Application") when there's no numeric price, or the rate hasn't
// loaded yet for a USD conversion.
export function formatListingPrice(
  price: number | null | undefined,
  priceDisplay: string | null | undefined,
  currency: 'NGN' | 'USD',
  rate: number | null
): string {
  if (!price) return priceDisplay || 'Price On Application'

  if (currency === 'NGN') {
    return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(price)
  }

  if (rate == null) return priceDisplay || 'Price On Application'
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(price * rate)
}

export function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}

export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export const categoryLabels: Record<string, string> = {
  real_estate:        'Real Estate',
  supercar:           'Supercars',
  yacht:               'Yachts',
  decor:               'Interior Decor',
  commercial:          'Commercial',
  lifestyle:           'Lifestyle',
  shortlet:            'Shortlets',
  executive_services:  'Chauffeur & Security',
  private_services:    'Private Services',
}

export const categoryHrefs: Record<string, string> = {
  real_estate:        '/catalog/real-estate',
  supercar:           '/catalog/supercars',
  yacht:               '/catalog/yachts',
  decor:               '/catalog/decor',
  commercial:          '/catalog/commercial',
  lifestyle:           '/catalog/lifestyle',
  shortlet:            '/catalog/shortlets',
  executive_services:  '/catalog/executive-services',
  private_services:    '/catalog/private-services',
}

export const categoryImages: Record<string, string> = {
  real_estate:        'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=800&q=80',
  supercar:           'https://images.unsplash.com/photo-1544636331-e26879cd4d9b?w=800&q=80',
  yacht:               'https://images.unsplash.com/photo-1567899378494-47b22a2ae96a?w=800&q=80',
  decor:               'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?w=800&q=80',
  commercial:          'https://images.unsplash.com/photo-1486325212027-8081e485255e?w=800&q=80',
  lifestyle:           'https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=800&q=80',
  shortlet:            'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=800&q=80',
  executive_services:  'https://images.unsplash.com/photo-1563720223185-11003d516935?w=800&q=80',
  private_services:    'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?w=800&q=80',
}

// Spec keys are stored as typed by admins or seeds ("topSpeed", "year_built",
// "km"). Shoppers should read "Top Speed", "Year Built", "Mileage".
const SPEC_LABELS: Record<string, string> = { km: 'Mileage', hp: 'Horsepower', bhp: 'Horsepower', sqm: 'Floor Area', loa: 'Length Overall' }

export function specLabel(key: string): string {
  const known = SPEC_LABELS[key.toLowerCase()]
  if (known) return known
  return key
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

// Turn pasted prose or comma lists into outline points.
// Splits on line breaks, bullets and semicolons; long comma lists become
// items; very long sentences are left for the admin to edit.
export function splitHighlights(text: string): string[] {
  const parts = text
    .split(/\r?\n|•|·|;|•|(?:^|\s)-\s+/)
    .flatMap((p) => (p.split(',').length >= 3 && p.length < 400 ? p.split(',') : [p]))
    .map((p) => p.replace(/^[\s*\-–—]+|[\s.]+$/g, '').trim())
    .map(tidyPoint)
    .filter((p) => p.length >= 2 && p.length <= 90)
  return [...new Set(parts)].slice(0, 12)
}

// Strip conversational lead-ins so prose reads as an outline point:
// "This villa comes with an infinity pool" -> "Infinity pool",
// "plus a private chef on request" -> "Private chef on request".
function tidyPoint(point: string): string {
  let p = point
    // Only strip when the lead-in describes the listing itself ("This
    // villa…", "The apartment…") or the point starts with the verb, so
    // "Chef has 10 years experience" keeps its subject.
    .replace(/^(?:(?:this|the|it|our|each|every)\b.{0,50}?\s)?(comes with|come with|features|featuring|includes|including|offers|offering|boasts|has|have)\s+/i, '')
    .replace(/^(and|plus|also|with|as well as|along with)\s+/i, '')
    .replace(/^(an?|the)\s+/i, '')
    .trim()
  if (!p) p = point.trim()
  return p.charAt(0).toUpperCase() + p.slice(1)
}
