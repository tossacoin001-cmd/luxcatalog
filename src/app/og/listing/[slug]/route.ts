import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { categoryPhoto, homePhoto, previewFrom, previewResponse } from '@/lib/og-image'

// A listing shared on its own shows that product's first photo. Only published
// listings have one: an unpublished listing's photo must not leak. If the
// photo cannot be used, the collection's photo stands in.
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  if (!/^[A-Za-z0-9-]{1,160}$/.test(slug)) return new NextResponse('Not found', { status: 404 })
  const listing = await prisma.listing.findFirst({ where: { slug, published: true }, select: { images: true, category: true } })
  if (!listing) return new NextResponse('Not found', { status: 404 })
  return previewResponse(await previewFrom(...listing.images.slice(0, 3), categoryPhoto(listing.category), homePhoto()))
}
