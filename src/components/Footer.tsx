import BrandLogo from '@/components/BrandLogo'
import Link from 'next/link'
import { MessageCircle, Phone } from 'lucide-react'
import { whatsappLink, PHONE_LINK, PHONE_DISPLAY } from '@/lib/contact'

const footerLinks = {
  Catalog: [
    { label: 'Real Estate', href: '/catalog/real-estate' },
    { label: 'Shortlets', href: '/catalog/shortlets' },
    { label: 'Supercars', href: '/catalog/supercars' },
    { label: 'Yachts', href: '/catalog/yachts' },
    { label: 'Chauffeur & Security', href: '/catalog/executive-services' },
    { label: 'Private Services', href: '/catalog/private-services' },
    { label: 'Interior Decor', href: '/catalog/decor' },
    { label: 'Commercial', href: '/catalog/commercial' },
    { label: 'Lifestyle', href: '/catalog/lifestyle' },
  ],
  Platform: [
    { label: 'Become a Partner', href: '/partners' },
    { label: 'AI Discovery', href: '/discover' },
    { label: 'Saved Assets', href: '/saved' },
    { label: 'Dashboard', href: '/dashboard' },
  ],
  Company: [
    { label: 'About', href: '/about' },
    { label: 'Contact', href: '/contact' },
    { label: 'Privacy Policy', href: '/privacy' },
    { label: 'Terms of Service', href: '/terms' },
    { label: 'Get the app', href: '/app' },
  ],
}

export default function Footer() {
  return (
    <footer
      style={{
        background: '#ece6d9',
        borderTop: '1px solid #d6cfbf',
      }}
    >
      <div className="max-w-7xl mx-auto px-6 md:px-12 py-16 md:py-20">
        {/* Top row */}
        <div className="flex flex-col lg:flex-row gap-12 lg:gap-0 justify-between">
          {/* Brand */}
          <div className="max-w-xs">
            <Link href="/" className="inline-flex items-center min-h-11" aria-label="ALLIO, home">
              <BrandLogo className="h-8 w-auto" />
            </Link>
            <p
              className="mt-5 text-sm leading-relaxed"
              style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}
            >
              <span className="block text-base italic" style={{ color: '#14130f', fontFamily: 'var(--font-playfair)' }}>All in one. Privately yours.</span>
              <span className="block mt-2">Homes, stays, cars, yachts and security, arranged by one private team.</span>
            </p>
            {/* Direct contact */}
            <div className="mt-4 flex flex-col">
              <a
                href={whatsappLink("Hello, I'd like to speak with an ALLIO specialist.")}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 min-h-11 text-sm transition-colors hover:text-lux-text w-fit"
                style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}
              >
                <MessageCircle size={14} />
                WhatsApp: {PHONE_DISPLAY}
              </a>
              <a
                href={PHONE_LINK}
                className="inline-flex items-center gap-2 min-h-11 text-sm transition-colors hover:text-lux-text w-fit"
                style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}
              >
                <Phone size={14} />
                Call: {PHONE_DISPLAY}
              </a>
            </div>
          </div>

          {/* Link columns */}
          <div className="grid grid-cols-[repeat(2,max-content)] justify-between md:grid-cols-3 gap-x-4 gap-y-10 md:gap-x-16">
            {Object.entries(footerLinks).map(([heading, links]) => (
              <div key={heading}>
                <h4
                  className="text-xs tracking-[0.2em] uppercase mb-5"
                  style={{ color: '#14130f', fontFamily: 'var(--font-inter)' }}
                >
                  {heading}
                </h4>
                <ul className="flex flex-col">
                  {links.map((link) => (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        className="inline-flex items-center min-h-11 whitespace-nowrap text-sm transition-colors hover:text-lux-text"
                        style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom bar */}
        <div
          className="mt-14 pt-8 flex flex-col md:flex-row items-center justify-between gap-4"
          style={{ borderTop: '1px solid #d6cfbf' }}
        >
          <p
            className="text-xs tracking-wider"
            style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}
          >
            &copy; {new Date().getFullYear()} ALLIO. All rights reserved.
          </p>
          <p
            className="text-xs tracking-wider"
            style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}
          >
            Crafted by{' '}
            <a
              href="https://tossacoin.com"
              className="inline-flex items-center min-h-11 hover:text-lux-text transition-colors"
              style={{ color: '#5e584c' }}
            >
              Toss Enterprise
            </a>
          </p>
        </div>
      </div>
    </footer>
  )
}
