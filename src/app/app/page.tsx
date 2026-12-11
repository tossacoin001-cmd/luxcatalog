import type { Metadata } from 'next'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import InstallApp from '@/components/InstallApp'
import { pageMeta } from '@/lib/seo-metadata'

export const metadata: Metadata = pageMeta({
  title: 'Get the ALLIO app',
  fullTitle: 'Get the ALLIO app',
  description: 'Put ALLIO on your phone or computer straight from the website: iPhone, Android, Chrome and Edge. No app store needed.',
  path: '/app',
})

export default function AppPage() {
  return (
    <div style={{ background: '#f4f0e8', minHeight: '100vh' }}>
      <Navbar />
      <main className="pt-32 pb-20 px-5 md:px-12">
        <div className="max-w-2xl mx-auto">
          <h1 className="text-4xl md:text-5xl" style={{ fontFamily: 'var(--font-playfair)', color: '#14130f' }}>
            Get the ALLIO app
          </h1>
          <p className="mt-4 text-base leading-relaxed" style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}>
            Put ALLIO on your home screen straight from this website. It opens full screen like any app, takes a few
            seconds, and needs no app store. Versions for the App Store and Google Play will follow.
          </p>
          <InstallApp />
        </div>
      </main>
      <Footer />
    </div>
  )
}
