# Moving from Vercel to Cloudflare (T-026)

Checked 7 December 2026 against `main` (d25e79c). Status: **compatibility
checked and tests written; no application code changed; the live site is
untouched.**

## Verdict

Possible. The app **builds** for Cloudflare Workers with
`@opennextjs/cloudflare` 1.20.20 (Worker 20.8 MB, 4.8 MB compressed). It has
**not yet been run** there: Cloudflare's tools do not support Windows 10.

## What blocks it

### Needs the Founder
| # | Blocker | What is needed |
|---|---|---|
| F1 | No Cloudflare account signed in on this machine | Create or sign in (`npx wrangler login`) |
| F2 | The free plan allows 10 ms of CPU per request; password hashing and image work need more | Workers Paid, from US$5 a month |
| F3 | `BETTER_AUTH_SECRET` must be **exactly the same** on the new host, or two-factor sign-in (including the administrator's) stops working | Keep a copy of the value before moving. If Vercel will not show it, plan a 2FA reset first |
| F4 | All other secrets (database, SMTP, Paystack, Turnstile, cron, owner email) must be entered again | Have them to hand |
| F5 | No domain yet (T-005). The address would change from `luxcatalog.vercel.app` | Buy the domain first. Then update the Paystack webhook, Turnstile allowed hosts, `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL` and search consoles. Visitors sign in again |

### Code and data
| # | Blocker | Fix |
|---|---|---|
| C1 | **Security:** `clientIp` trusts the first `x-forwarded-for`; Cloudflare appends to it, so rate limits could be dodged and audit-log addresses faked. Sign-in limits use it too | Trust `cf-connecting-ip`, only when `TRUSTED_IP_HEADER` says we are on Cloudflare |
| C2 | **Security:** HSTS and the http-to-https redirect come from Vercel today | Send HSTS ourselves; turn on "Always Use HTTPS" |
| C3 | **Security:** Hyperdrive caches query results by default; sessions, roles and rate limits would be stale | Create it with caching disabled |
| C4 | Every live listing photo is on Vercel Blob; partner documents are in a private Vercel Blob store | Copy to two R2 buckets (one public, one private), rewrite the addresses in the database (Founder runs the SQL) |
| C5 | Admin photo upload and partner document upload use `@vercel/blob` (and Vercel's own identity) | Rewrite for R2 |
| C6 | `sharp` (link-preview pictures) cannot run on Workers | Cloudflare Images binding |
| C7 | One database client is shared by all requests | One per request, through Hyperdrive. The database stays on Neon |
| C8 | The build misses the Postgres driver's Cloudflare files | `serverExternalPackages` plus `outputFileTracingIncludes` for `pg-cloudflare` (tried: fixes it) |
| C9 | Cached pages and `revalidatePath` need storage | R2 (cache), D1 (tags), Durable Object (queue) |
| C10 | Vercel Cron | Cron Trigger and a small custom worker |
| C11 | `next/image` resizing | Cloudflare Images binding |

### Tooling and risk
- **Windows 10** is unsupported: the runtime does not start, and the build fails
  on symlinks. Build, test and deploy from GitHub Actions (Linux).
- `proxy.ts` support in the adapter is marked **experimental**.
- Cloudflare now recommends **vinext** (beta) over this adapter. We stay with the
  adapter: it builds this app, and vinext reimplements Next.js.
- **Not yet proven:** email over SMTP, sign-in, payments and uploads inside the
  Cloudflare runtime.

## Order of work

1. Code fixes C1, C2 (safe on Vercel too, can ship first).
2. Adapter, `wrangler.jsonc`, database, cache, cron; run in GitHub Actions.
3. Images and storage (C4 to C6, C11).
4. Preview on a `workers.dev` address: parity tests, then the full suites.
5. Domain, secrets, photo copy, switch. Keep Vercel running for two weeks as the
   way back.

## Tests

- `npx tsx qa/suites/cf-readiness-unit.ts`: is the code ready? Today 2 pass,
  19 fail. All must pass before a preview.
- `BASE=<address> node qa/suites/cf-parity-e2e.mjs`: does the host behave the
  same? Read-only. Live Vercel today: 40 pass, 1 fails (photos, C4).
  `ALLOW_WRITES=1` adds the rate-limit abuse check, for test deployments only.

Neither is in `qa/run.sh --all` until the move starts.
