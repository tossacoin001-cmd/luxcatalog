'use client'
import { useEffect } from 'react'

// Registers the service worker (public/sw.js) so the site can be installed
// as an app and shows the offline page when the connection drops.
export default function ServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {})
  }, [])
  return null
}
