import { isIP } from 'node:net'
import { prisma } from '@/lib/prisma'

// Abuse protection for public endpoints (enquiries, Discover, booking
// holds). Sign-in has its own limits from the auth library.

// The visitor's address. Vercel replaces x-forwarded-for with the address it
// saw, so a visitor cannot choose it there. Anything that is not an address is
// ignored. Locally there is none.
export function clientIp(headers: Headers) {
  for (const name of ['x-forwarded-for', 'x-real-ip']) {
    const value = headers.get(name)?.split(',')[0]?.trim()
    if (value && isIP(value)) return value
  }
  return 'local'
}

// Fixed-window limit stored in the shared RateLimit table (keys prefixed so
// they never collide with the auth library's). Returns false once `limit`
// requests have been made in the current window. One statement, so requests
// arriving together cannot all slip through.
// For our rows `lastRequest` holds when the window ENDS: the auth library
// deletes rows whose time is more than a few minutes old, which would
// otherwise end an hourly limit early.
export async function rateLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  const now = BigInt(Date.now())
  const ends = now + BigInt(windowMs)
  const [row] = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("id", "key", "count", "lastRequest")
    VALUES (${crypto.randomUUID()}, ${`lux:${key}`}, 1, ${ends})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."lastRequest" <= ${now} THEN 1 ELSE LEAST("RateLimit"."count", ${limit}) + 1 END,
      "lastRequest" = CASE WHEN "RateLimit"."lastRequest" <= ${now} THEN ${ends} ELSE "RateLimit"."lastRequest" END
    RETURNING "count"`
  return row.count <= limit
}

// Cloudflare Turnstile check for forms used without an account. Passes when
// Turnstile isn't configured (local development), like the sign-in check.
export async function verifyHuman(token: unknown, ip: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY
  if (!secret) return true
  if (typeof token !== 'string' || !token) return false
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret, response: token, ...(ip !== 'local' ? { remoteip: ip } : {}) }),
    })
    const data = (await res.json()) as { success?: boolean }
    return data.success === true
  } catch {
    return false
  }
}
