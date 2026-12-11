'use client'
import { useEffect, useState, useSyncExternalStore } from 'react'
import BrandLogo from '@/components/BrandLogo'

type Platform = 'ios' | 'android' | 'desktop'
type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

const STEPS: Record<Platform, { title: string; steps: string[] }> = {
  ios: {
    title: 'iPhone and iPad',
    steps: ['Open this page in Safari.', 'Tap Share (the square with an arrow pointing up).', 'Scroll down and tap Add to Home Screen.', 'Tap Add. ALLIO is now on your home screen.'],
  },
  android: {
    title: 'Android',
    steps: ['Open this page in Chrome.', 'Tap Install app below, or open the menu (three dots) and tap Install app.', 'Tap Install. ALLIO is now with your other apps.'],
  },
  desktop: {
    title: 'Computer (Chrome and Edge)',
    steps: ['Open this page in Chrome or Edge.', 'Click Install app below, or the install icon at the right of the address bar.', 'Click Install. ALLIO opens in its own window.'],
  },
}

function detect(ua: string): Platform {
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1)) return 'ios'
  if (/Android/.test(ua)) return 'android'
  return 'desktop'
}

const nothing = () => () => {}

export default function InstallApp() {
  // Read from the browser without setting state in an effect; the server
  // renders the iPhone steps first and the browser re-orders on arrival.
  const platform = useSyncExternalStore<Platform>(nothing, () => detect(navigator.userAgent), () => 'ios')
  const standalone = useSyncExternalStore(nothing, () => window.matchMedia('(display-mode: standalone)').matches, () => false)
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null)
  const [justInstalled, setInstalled] = useState(false)
  const installed = standalone || justInstalled

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault()
      setPrompt(e as InstallPrompt)
    }
    const onInstalled = () => {
      setInstalled(true)
      setPrompt(null)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const install = async () => {
    if (!prompt) return
    await prompt.prompt()
    const choice = await prompt.userChoice
    if (choice.outcome === 'accepted') setInstalled(true)
    setPrompt(null)
  }

  const order: Platform[] = [platform, ...(['ios', 'android', 'desktop'] as Platform[]).filter((p) => p !== platform)]
  const sans = { fontFamily: 'var(--font-inter)' }

  return (
    <div className="mt-10">
      <div className="flex items-center gap-5 p-5" style={{ background: '#14130f' }}>
        <BrandLogo variant="mark" tone="ivory" height={64} />
        <div>
          <p className="text-lg" style={{ fontFamily: 'var(--font-playfair)', color: '#f4f0e8' }}>ALLIO</p>
          <p className="text-sm italic" style={{ fontFamily: 'var(--font-playfair)', color: '#c9a867' }}>All in one. Privately yours.</p>
        </div>
      </div>

      {installed ? (
        <p className="mt-6 text-base" style={{ color: '#14130f', ...sans }} role="status">
          ALLIO is installed on this device. You can open it from your home screen or app list.
        </p>
      ) : (
        prompt && (
          <button
            type="button"
            onClick={install}
            className="mt-6 inline-flex items-center justify-center min-h-12 px-8 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{ background: '#14130f', color: '#f4f0e8', ...sans }}
          >
            Install app
          </button>
        )
      )}

      <div className="mt-10 flex flex-col gap-10">
        {order.map((p) => (
          <section key={p} data-platform={p} aria-labelledby={`install-${p}`}>
            <h2 id={`install-${p}`} className="text-2xl" style={{ fontFamily: 'var(--font-playfair)', color: '#14130f' }}>
              {STEPS[p].title}
              {p === platform && <span className="block sm:inline sm:ml-3 text-sm sm:align-middle" style={{ color: '#7a5c24', ...sans }}>Your device</span>}
            </h2>
            <ol className="mt-4 flex flex-col gap-3 list-decimal pl-5 text-base leading-relaxed" style={{ color: '#3d3a33', ...sans }}>
              {STEPS[p].steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </section>
        ))}
      </div>

      <p className="mt-12 text-sm leading-relaxed" style={{ color: '#5e584c', ...sans }}>
        The app is the same ALLIO you are using now, so it is always up to date. It keeps no copy of your account,
        bookings or payments on the device.
      </p>
    </div>
  )
}
