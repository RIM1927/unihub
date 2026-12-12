# Testing

Rule: a test is reported as passing only when it was executed and passed. Results below are from 11 Dec 2026 on Node 22, PostgreSQL 16.15, Chrome (system), Next.js production build.

## How to run
```bash
# one-time: PostgreSQL 16 with btree_gist + citext; create unihub_test and unihub_e2e databases
npm test                 # Vitest: unit + integration against real Postgres (resets unihub_test)
npm run build            # production build
npx playwright test      # E2E + accessibility + responsive + screenshots (resets & seeds unihub_e2e, starts `next start`)
npm run typecheck && npm run lint
```
CI (`.github/workflows/ci.yml`) runs all of the above with a PostgreSQL 16 service container and Playwright's Chromium.

## Results (latest local run)
| Suite | Result |
|---|---|
| TypeScript (`tsc --noEmit`, strict) | 0 errors |
| ESLint (next core-web-vitals + React compiler rules) | 0 errors, 6 warnings (CSV download `<a>` links; intentional) |
| Vitest unit + DB integration | **49 passed / 49** (5 files) |
| Next.js production build | Succeeds (69 routes; warnings only for local-disk file tracing) |
| Playwright E2E + quality | **28 passed / 28** |
| `npm audit --omit=dev` | 0 vulnerabilities |

### Unit (`tests/unit/core.test.ts`)
Money parsing/formatting without floats; commission half-up rounding including 10,000 randomized cases cross-checked against the SQL formula; Malaysia time conversion; slot generation (hours, breaks, busy ranges, buffers, blocked dates, minimum notice, horizon); scoped permissions; marketplace query builder is fully parameterised (SQL-injection payload stays a parameter); upload sniffing rejects SVG/HTML.

### Integration against PostgreSQL (`tests/integration`)
- **Orders:** server-side totals; idempotent checkout; **30 concurrent checkouts for 10 units → exactly 10 orders, stock 0**; cross-university buyer rejected; own-business purchase rejected; full state machine with events; buyer can't accept or skip states; cancel releases stock and fails pending payment; stranger sees 0 rows (RLS); transition table exhaustively checked.
- **Bookings:** slots respect hours; **15 concurrent requests for one slot → exactly 1 booking**; buffer enforced; buyers see taken slots as unavailable while RLS hides other buyers' bookings; reschedule into a taken slot refused; cancellation frees the slot; completion gated by start time; blocked dates.
- **Finance:** evidence doesn't confirm; buyer can't confirm own payment; **5 concurrent confirmations → 1 confirmation, 1 commission record**; partial + full refunds with commission adjustments; over-refund rejected; ledger immutable; policy change doesn't alter history; disputes; settlement allocation and over-payment rejection; reconciliation clean, and flags a tampered record.
- **Trust & auth:** register → email token (single-use) → login; weak password / duplicate email; no account enumeration on reset; reset revokes sessions; suspension revokes sessions and blocks login; institutional email verification (wrong domain, wrong code, right code); document review scoped to moderator's university (other moderator gets 0 rows); rejection → resubmission → approval; moderator analytics scoped; messaging membership + RLS insert refusal + blocking; reviews only after completion, once, buyer only; reports and moderated removal audited; audit log append-only; **retention deletes the document file and media row but keeps the decision**.

### End-to-end in Chrome (`tests/e2e/journeys.spec.ts`)
1. **Buyer:** sign up → confirm email → verify via institutional email code → choose campus → search → product page → add to cart → checkout (cash) → message seller → seller accepts/prepares/ready/completes and confirms payment → commission record created → buyer reviews.
2. **Seller:** sign up → verify → create business → pickup point → product with option & stock → appointment service → weekly hours → submit → moderator approves → publish listings → buyer orders & books → seller fulfils & confirms both payments → analytics shows RM 15.00 → finance shows RM 0.75 commission (5% development policy) → CSV export contains the order; another business's export refused.
3. **Admin/moderator:** buyer opens dispute → moderator rejects a verification with reason, removes a listing, resolves the dispute → moderator blocked from commission settings → admin views payments and development-only policy, adds a campus → audit log shows the actions.
4. **Authorization:** guests redirected to sign in; non-staff get the 404 page on `/admin`; another buyer's order shows the 404 page; unverified users can browse but are told they can't transact.

### Accessibility, security headers, responsive (`tests/e2e/quality.spec.ts`)
- axe-core (WCAG 2.0/2.1/2.2 A and AA rule sets): **0 serious or critical violations** on 17 public pages and 13 signed-in pages (buyer, seller, admin).
- CSP with nonce, `frame-ancestors 'none'`, `nosniff`, no `x-powered-by`.
- Keyboard: skip link is first focus and moves to main content.
- No horizontal overflow at 375, 390, 768, 1024, 1440 px on home, marketplace, listing, about, become-a-seller.
- Screenshots saved to `docs/screenshots/`.

Automated checks do not prove WCAG conformance; a manual audit (screen reader, zoom 200%, focus order on every flow) is still required — see KNOWN_LIMITATIONS.md.

## Performance (Lighthouse 12, mobile emulation, production build on localhost)
| Page | Performance | Accessibility | Best practices | SEO | LCP | TBT | CLS |
|---|---|---|---|---|---|---|---|
| `/` | 87 | 100 | 100 | 100 | 2.1 s | 480 ms | 0 |
| `/campus/aiu` | 94 | 98 | 100 | 90 | 2.8 s | 150 ms | 0.001 |
| `/campus/aiu/kedah-crumb-co/fudgy-brownie-box` | 93 | 100 | 100 | 90 | 2.6 s | 210 ms | 0.001 |
| `/about` | 95 | 100 | 100 | 100 | 2.6 s | 150 ms | 0.001 |
Localhost numbers exclude real network latency and include no photographs yet; re-measure on the deployed preview.

## Not yet automated
Rate-limit thresholds end-to-end; email delivery through a real provider; file upload of real images through the browser in E2E (covered at service level); booking completion/no-show in E2E (time-gated; covered in integration tests with an injected clock); WebKit/Firefox.
