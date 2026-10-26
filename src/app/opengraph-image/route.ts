import { homePhoto, previewFrom, previewResponse } from '@/lib/og-image'

// The address people already shared before previews had photos: same picture
// as /og/home, served directly (some apps do not follow redirects for images).
export async function GET() {
  return previewResponse(await previewFrom(homePhoto()))
}
