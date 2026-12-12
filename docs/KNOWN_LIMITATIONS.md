# Known Limitations

## External blockers
1. **GitHub repository missing.** This session's GitHub credential cannot create repositories (`POST /user/repos` is not permitted) and `RIM1927/unihub` does not exist. All work is in local commits. Founder action: create an empty private repository.
2. **No licensed media.** Unsplash, Pexels, Mixkit, Coverr and Google Fonts hosts are blocked by this environment's network policy, so no photo or video could be downloaded or verified. The site uses typographic media slots (`src/lib/media-slots.ts`) and listing tiles that show real facts. To add media: download approved files, place them in `public/media/`, set the slot's `image`/`video`, and record source, creator and licence in MEDIA_MANIFEST.md. Pinterest, Behance image boards and Awwwards/SiteInspire visuals were not viewable (text extraction only).
3. **No hosting, database or email credentials.** Nothing is deployed. Email is queued in `email_outbox`; the Resend adapter is implemented but has never sent a real message.
4. **No payment provider.** By design. DuitNow and cash are recorded manually.

## Pending founder decisions
Commission rate (D-01), overdue handling (D-02), UniHub's settlement account (D-03), founder names/roles/bios/LinkedIn and publication consent, hackathon name/date/awards with proof, official contact details, production domain, legal review of Privacy Policy, Terms and Community Guidelines, under-18 policy, prohibited-items list.

## Technical limitations
- **Storage:** local disk adapter only. A production deployment on serverless hosting needs an S3-compatible/Supabase Storage implementation of `putObject/getObject/deleteObject` before uploads will persist.
- **Realtime:** messages refresh every 15 s; no push/websocket delivery.
- **`/admin` and other `notFound()` responses** render the 404 page but may return HTTP 200 because the shared layout streams first. Content is never exposed; status-code-based monitoring should check page content.
- **Admin multi-button forms** rely on the clicked button's `name/value` in form data (works in Chrome; verified in E2E). Older browsers without `SubmitEvent.submitter` are unsupported.
- **RLS** protects against query mistakes, not compromised server code (the app sets its own user context).
- **Rate limiting** uses Postgres fixed windows; it is per-IP from `x-forwarded-for`, which must be set by a trusted proxy (Vercel does).
- **Accessibility:** automated axe checks pass with 0 serious/critical issues; a manual WCAG 2.2 AA audit (screen readers, 200% zoom, every flow) has not been done, so formal conformance is not claimed.
- **Browsers:** E2E runs on Chrome only.
- **Seeded demo sellers** have no DuitNow QR images, so DuitNow is disabled for them; the DuitNow flow is covered in integration tests and by sellers who upload a QR.
- **Founder-03 portrait** is framed tighter than the other two (landscape original).
- **Analytics** are computed on request; large datasets would need materialised views.
- **i18n:** English only.
- **TypeScript 7** not adopted (tooling compatibility); pinned to 5.9.3.

## Soft 404s on dynamic routes (framework behaviour)
Unknown campuses, businesses, listings and orders render the not-found page with HTTP **200** plus
`<meta name="robots" content="noindex">`. Next.js 16 starts streaming the layout before `notFound()`
runs, so the status cannot change (see `node_modules/next/dist/docs/app/api-reference/functions/not-found.md`).
Removing `loading.tsx` was tested and does not change it. Unmatched URLs still return a real 404.
Search engines skip these pages because of the `noindex` tag. Fixing this would mean resolving the
entity in the proxy before rendering. That's a possible follow-up, not a blocker.
