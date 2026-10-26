import { homePhoto, previewFrom, previewResponse } from '@/lib/og-image'

// The picture for the home page and every page without a photo of its own.
export async function GET() {
  return previewResponse(await previewFrom(homePhoto()))
}
