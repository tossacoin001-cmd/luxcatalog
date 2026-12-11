# Domain: buying it and moving the site

The brand is **ALLIO** ("All in one. Privately yours."), renamed from Lux
Catalog in December 2026 (T-029). Current live address until the move:
`https://luxcatalog.vercel.app` (Vercel).

## Which domain

Main address: **allioprivate.com** (no registry record on 2026-12-11; a
point-in-time check, not a hold). Also free then, to buy and point at the main
one: `theallio.com`, `askallio.com`, `allio.africa`. `allio.ng` and
`allio.com.ng` could not be confirmed (ask a Nigerian registrar). Taken:
allio.com, allio.co, allio.io, allio.app, getallio.com, myallio.com.

## Where to buy

Recommended: **Cloudflare Registrar** for `.com`. It charges the wholesale
price with no markup on registration or renewal, includes privacy and strong
DNS. Fallback: **Namecheap**. **Vercel Domains** is the easiest to connect but
is usually dearer; buying elsewhere and pointing the domain at Vercel is normal
and costs nothing extra.

Buy it under the Founder's own account and email (not an agent's), turn on
auto-renew, and use two-step sign-in on the registrar account.

## Moving the site (after the Founder buys)

The rebrand is already in the code. Nothing forwards from the old address
until step 2 is done (the old-address redirect only switches on when the site
address is a different domain).

1. Vercel project > Settings > Domains > add `allioprivate.com` (and `www`);
   copy the DNS records Vercel shows into the registrar's DNS.
2. Set `NEXT_PUBLIC_APP_URL` and `BETTER_AUTH_URL` in Vercel (Production) to
   `https://allioprivate.com` and redeploy. From this deploy, every page on
   `luxcatalog.vercel.app` answers 308 to the same page on the new domain. The
   payment webhook is never redirected.
3. Cloudflare Turnstile: add the new hostname to the widget.
4. Brevo (email): verify the new domain for sending (SPF, DKIM, DMARC records),
   and create a mailbox such as `concierge@allioprivate.com`; then set
   `NEXT_PUBLIC_CONTACT_EMAIL` to it. Keep "block unknown IPs" OFF.
5. Paystack: update the webhook URL to the new address (test mode).
6. Search Console and Bing Webmaster: add the new site, submit its sitemap,
   and use Change of Address if it accepts the old vercel.app property. Keep the
   redirects for at least a year.
7. Run `bash qa/run.sh rebrand-e2e install-app-e2e` against the local build,
   then smoke-test the live site: sign in (everyone signs in again on the new
   domain), enquiry, a booking up to the Paystack page, install the app.

## Things the rename changed on purpose

- New bookings are `ALO-XXXXXX`. Old `LUX-XXXXXX` bookings are still confirmed
  when paid (`isBookingReference` in `src/lib/brand.ts`).
- Partner agreements are at version 2.0, so partners are asked to sign again
  (the text promises 30 days' notice). They say ALLIO and the domain until the
  company is registered; then put the registered name and RC number in
  `COMPANY` in `src/lib/agreements.ts` and bump the versions again.
- Authenticator apps show new two-step accounts under ALLIO; existing codes
  keep working under their old label.
- Internal keys keep their old names on purpose (`lux-cart`, `lux-currency`,
  `lux-chat-v1`, `lux:` rate limits, `/api/lux`): renaming them would empty
  carts and chats for no gain.
