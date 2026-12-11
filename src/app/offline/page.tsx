import type { Metadata } from 'next'
import BrandLogo from '@/components/BrandLogo'

export const metadata: Metadata = { title: 'Offline', robots: { index: false, follow: false } }

// Shown by the service worker when there is no connection.
export default function OfflinePage() {
  return (
    <main className="min-h-screen flex items-center justify-center px-6" style={{ background: '#f4f0e8' }}>
      <div className="max-w-sm text-center">
        <BrandLogo variant="mark" height={72} className="mx-auto" />
        <p className="sr-only">ALLIO</p>
        <h1 className="mt-6 text-3xl" style={{ fontFamily: 'var(--font-playfair)', color: '#14130f' }}>
          You are offline
        </h1>
        <p className="mt-3 text-base leading-relaxed" style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}>
          ALLIO needs a connection to show live prices and dates. Check your signal or Wi-Fi, then try again.
        </p>
        {/* A plain link on purpose: it makes a full request, which is what a retry after a dropped connection needs. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a
          href="/"
          className="mt-8 inline-flex items-center justify-center min-h-11 px-6 text-sm"
          style={{ background: '#14130f', color: '#f4f0e8', fontFamily: 'var(--font-inter)' }}
        >
          Try again
        </a>
      </div>
    </main>
  )
}
