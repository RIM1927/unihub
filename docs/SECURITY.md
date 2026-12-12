# UniHub Security & Privacy

Status (11 Dec 2026): implemented controls are verified by tests listed in TESTING.md. As built:
- **Implemented & tested:** server-side permission checks + RLS (app role without BYPASSRLS); university-scoped moderator permissions; scrypt password hashing; hashed session tokens in HTTP-only SameSite=Lax cookies (Secure in production); single-use hashed email tokens; session revocation on password reset/change/suspension; per-request CSP nonce, `frame-ancestors 'none'`, HSTS (production), nosniff, Referrer-Policy, Permissions-Policy; Next.js server-action origin checks (CSRF); parameterised SQL only; magic-byte upload validation with image re-encoding (EXIF stripped), SVG/HTML rejected, size limits; private media served only through an authorised route with `no-store` and sandbox CSP; verification-document retention (30 days); append-only audit and financial ledgers; Postgres rate limits on auth, verification, checkout, bookings, messages, reports, contact; honeypot on the public contact form; no account enumeration on password reset; CSV formula-injection guard; `npm audit` clean; CI secret scan.
- **Not yet done:** MFA for staff, captcha, external error monitoring, production object-storage adapter, formal penetration test, legal review.

The original plan follows.

## 1. Threat model (top risks)

| # | Threat | Impact | Primary controls |
|---|---|---|---|
| T1 | Cross-university data access (moderator or user reads another campus's orders, messages, documents) | Privacy breach | RLS on every table; university-scoped helper functions; isolation test suite |
| T2 | Forged payment confirmation (buyer marks own payment confirmed; fake screenshot accepted automatically) | Financial loss, disputes | Only seller staff or admin can confirm; evidence never changes status; audit log |
| T3 | Oversell / double booking under concurrency | Broken trust | DB constraints + transactional functions; concurrency tests |
| T4 | Price/total tampering from the client | Financial loss | Server computes totals from DB prices; client amounts ignored |
| T5 | Verification document leak | Serious privacy breach | Private bucket, 5-minute signed URLs, reviewer-only access, retention deletion, access audit |
| T6 | Account takeover | Fraud | Rate-limited sign-in, email verification, session revocation, password policy, breach-notification plan |
| T7 | Malicious uploads (HTML/SVG with script, polyglots, oversized files) | XSS, storage abuse | Allow-list types, magic-byte check, re-encode images, no SVG uploads from users, size caps, `Content-Disposition` for documents |
| T8 | Stored XSS in listings, messages, reviews | Session theft | React escaping, no `dangerouslySetInnerHTML` on user content, strict CSP |
| T9 | Service-role key exposure | Full DB compromise | Server-only modules, env scoping, CI secret scan, key rotation runbook |
| T10 | Fake sellers / scams via off-platform payment | User harm | Seller approval, verified-business badge, report/block, in-app safety guidance, DuitNow QR attestation |
| T11 | Spam and enumeration | Abuse | Rate limits, generic auth error messages, captcha decision (D-11) |

## 2. Controls

| Control | Implementation | Phase | Test |
|---|---|---|---|
| Server-side authorisation | Policy checks in every action + RLS | 1→ | `tests/integration/rls/*`, `tests/unit/policy/*` |
| Row-level security | Enabled on all `app` tables; no direct writes to financial tables | 1 | Table×role matrix tests |
| Sessions | `@supabase/ssr` HTTP-only Secure SameSite=Lax cookies; refresh in middleware; global sign-out | 1 | e2e auth suite |
| CSRF | Server Actions' built-in Origin check; Route Handlers that change state verify `Origin`/`Host`; no state change on GET | 1 | integration |
| XSS | Escaped rendering; CSP `default-src 'self'` with nonces for scripts, `frame-ancestors 'none'`, `object-src 'none'` | 1 | header test + e2e |
| Input validation | Zod at every boundary; DB checks as backstop | 1→ | unit |
| Parameterised DB access | supabase-js / RPC only; no string-built SQL in app code | 1→ | lint rule + review |
| Rate limiting | `app.hit_rate_limit` on auth, verification codes, checkout, messaging, uploads, reports | 1–4 | integration |
| File uploads | Signed upload URLs, type/size allow-list, magic-byte verification, image re-encode (strips EXIF/GPS) | 2 | integration with crafted files |
| Private storage | `private-docs` bucket: verification docs, payment evidence, settlement evidence | 1–4 | RLS storage tests |
| Signed URLs | 5 min for documents, 1 h for private media | 1 | unit |
| Secrets | `.env.local` only, never committed; Vercel encrypted env; `.env.example` lists names only | 0 | CI secret scan (gitleaks) |
| Audit logging | Append-only `audit_logs`; written by every sensitive function | 1→ | integration |
| Tenant isolation | University-scoped FKs + RLS | 1 | isolation suite |
| Dependency checks | `npm audit --omit=dev` + Dependabot/Renovate; lockfile committed | 1 | CI |
| Security headers | HSTS, CSP, X-Content-Type-Options, Referrer-Policy `strict-origin-when-cross-origin`, Permissions-Policy | 1 | header test |
| Logging hygiene | No passwords, codes, document paths or message bodies in logs | 1 | review checklist |

## 3. Malaysian personal data protection — items for legal review

UniHub processes personal data in commercial transactions, so the Personal Data Protection Act 2010 (PDPA) applies. Points the team should take to a qualified Malaysian lawyer before launch:

- **2024 amendments.** The Personal Data Protection (Amendment) Act 2024 introduced mandatory data-protection-officer appointment, mandatory personal-data-breach notification and a data-portability right, phased in during 2025, and extended the Security Principle directly to data processors. The Personal Data Protection Department has issued guidelines (including on breach notification and DPOs). Confirm what applies to UniHub's scale and how to notify the Commissioner.
- **Notice and consent (L-02).** Bilingual (Malay/English) privacy notice at sign-up covering purposes, disclosure to sellers/buyers, retention, rights and contacts.
- **Sensitive data.** Student ID documents can reveal more than needed. Minimise (ask for a document showing name, university, validity only), allow redaction, delete after decision (L-03).
- **Processors and transfers.** Supabase and Vercel host outside Malaysia depending on region; confirm cross-border transfer basis and choose the Singapore region where available (C-01).
- **Breach response.** Runbook: detect → contain → assess harm/scale → notify Commissioner and affected users where required → record.
- **Data subject rights.** Access, correction, portability (export of profile, orders, bookings, messages), withdrawal of consent, account deletion with financial-record retention carve-out.
- **Minors (L-04).** Some first-year students may be under 18; decide age gate or guardian consent for selling.
- **Seller obligations.** Food safety, business registration (SSM) thresholds and tax are the seller's responsibility; Terms must say so and Community Guidelines must restrict prohibited items. Take advice on whether UniHub's commission model needs any registration.
- **Payments wording.** UniHub does not hold funds; avoid "protection", "guarantee" or "escrow" language. Confirm the commission-settlement arrangement doesn't make UniHub a payment service provider.

None of the above is legal advice; it's a list of questions for one.

## 4. Operational
- Branch protection on `main`, required reviews and CI (once a remote exists).
- Secrets rotated on staff change and after any suspected exposure; rotation steps in `docs/DEPLOYMENT.md`.
- Admin accounts require strong passwords now and MFA when enabled in Supabase Auth (Phase 4).
- Backups: Supabase daily backups (plan-dependent); point-in-time recovery decision (C-02).

## Dec 13 hardening
- `src/proxy.ts` sends signed-out requests to `/account`, `/studio`, `/admin`, `/messages` and `/notifications` to sign-in with a real 307 (it only checks that the cookie exists; authorization stays server-side).
- `src/lib/safe-next.ts` is the single validator for post-auth `next` targets. It closes an open redirect where `/sign-in?next=//evil.com` was accepted by the sign-in page, and it also rejects `/\host` and control characters. Covered by unit tests and by the e2e test for the 307.
