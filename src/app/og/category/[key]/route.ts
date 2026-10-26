import { NextResponse } from 'next/server'
import { ogCategoryKey } from '@/lib/og'
import { categoryPhoto, homePhoto, previewFrom, previewResponse } from '@/lib/og-image'

// A collection's own photo (Real Estate, Supercars, Yachts, ...).
export async function GET(_req: Request, { params }: { params: Promise<{ key: string }> }) {
  const category = ogCategoryKey((await params).key)
  if (!category) return new NextResponse('Not found', { status: 404 })
  return previewResponse(await previewFrom(categoryPhoto(category), homePhoto()))
}
