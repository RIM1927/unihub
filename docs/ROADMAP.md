# Implementation Roadmap

Each phase runs on its own branch (`phase/N-name`), ends with tests passing, docs updated, a commit (and PR once a remote exists), and a written review before the next phase starts. Acceptance criteria are pass/fail.

```
P0 Discovery ──▶ P1 Foundation ──▶ P2 Catalogue & Seller onboarding ──┬─▶ P3 Orders & Payments ──┐
                                                                     └─▶ P4 Bookings ───────────┼─▶ P6 Messaging, Reviews, Trust ─▶ P7 Admin & Analytics ─▶ P8 Hardening & Launch
                                                                                                 └─▶ P5 Commission & Settlement
```
P3 and P4 can run in parallel after P2. P5 needs P3 and P4. P6 needs P3/P4 for order-linked chat and eligible reviews.

---

### Phase 0 — Discovery & architecture ✅ (this commit, pending review)
Deliverables: competitor research, PRD, design system and brand mark, architecture, database draft with checks, media manifest, security plan, testing strategy, deployment plan, roadmap, open decisions, CLAUDE.md.
Acceptance: all docs present; schema draft check passes (20/20); founder originals preserved with hashes; no invented founder data, licences or integrations.

### Phase 1 — Foundation
Depends on: P0 review; Supabase project + region (C-01); decision D-05.
Scope: Next.js app scaffold (strict TS, Tailwind v4 with tokens, next/font Space Grotesk + Manrope), lint/format, Vitest + Playwright + axe, GitHub Actions CI; Supabase local stack; migrations from the schema draft; full RLS matrix; auth (sign-up/in/out, verify email, forgot/reset, session revocation); university directory + campus picker; affiliation verification (both paths) + moderator queue; app shell, header/footer, design-system primitives; public static pages with legal "draft" banners; About page with founder section wired to `founder_profiles` (hidden until confirmed).
Acceptance:
- `npm run typecheck`, `lint`, `test`, `test:e2e` all pass in CI on a clean checkout.
- RLS matrix: a test per (table, role, operation); 100% of cells covered.
- E2E: register → verify email → institutional-code affiliation → approved; document path → moderator approves → approved; rejected path shows reason.
- A moderator of University A gets 0 rows and a logged denial for University B's verification queue.
- Lighthouse accessibility ≥ 95 on Home, Sign up, About; axe: 0 serious/critical violations.
- No service-role key in any client bundle (CI grep on `.next/static`).

### Phase 2 — Catalogue, discovery & seller onboarding
Depends on: P1.
Scope: Become a Seller flow + business approval; Business Studio shell + onboarding checklist; listings (product with variants/stock, appointment service, request service); media uploads (images, optional seller video); categories; marketplace browse/search/filter/sort; product/service detail; storefront; favourites, saved businesses, recently viewed; listing reports; synthetic seed.
Acceptance:
- Search returns only listings from the selected university; filters combine correctly (property tests on the query builder).
- Upload rejects wrong MIME (by magic bytes), oversize files, and SVG; accepted images have EXIF stripped (test with a GPS-tagged fixture).
- Seller cannot edit another business's listing (API + RLS tests).
- p95 marketplace query < 300 ms on seed of 5,000 listings (local).
- Every page has loading/empty/error states (e2e snapshots).

### Phase 3 — Cart, checkout, orders, payments
Depends on: P2.
Scope: cart, idempotent checkout, stock reservation, pickup/delivery, order state machine, acceptance-window job, buyer & seller order screens and timelines, Cash + DuitNow QR direct, payment evidence upload, seller/admin confirmation, payment disputes, refunds recorded, notifications for each event.
Acceptance:
- 50 concurrent checkouts for a variant with stock 10 → exactly 10 orders, 40 `insufficient_stock` errors, stock 0, never negative.
- Same idempotency key twice → one order.
- Every disallowed transition (from the transition table) is rejected for every actor (generated test cases).
- Buyer cannot confirm their own payment; evidence upload leaves status `pending`.
- Totals computed server-side: a request with a tampered price creates an order at the DB price.

### Phase 4 — Booking engine
Depends on: P2 (can run alongside P3).
Scope: availability editor (hours, breaks, blocked dates), slot generation, instant vs approval bookings, reschedule, cancellation cut-off, no-show, buyer/seller booking screens, reminders, booking payments via the P3 payment model.
Acceptance:
- Slot generator unit tests: breaks, blocked ranges, buffers, min notice, max horizon, day boundaries in Asia/Kuala_Lumpur.
- 20 parallel requests for one slot → exactly 1 booking.
- Reschedule into a taken slot fails with a user-readable message; original booking unchanged.
- Keyboard-only user can pick a slot and book (axe + manual check recorded).

### Phase 5 — Commission & settlement
Depends on: P3, P4; **D-01 commission rate approved**.
Scope: commission policies (admin), evaluation on completion+confirmation, adjustments on refunds, outstanding balance, settlement submission and admin confirmation with allocation, seller earnings page, CSV export, reconciliation report.
Acceptance:
- Property test: for random orders/refunds, Σcommission − Σreversals − Σallocations = outstanding view, always.
- Rate change after placement does not change that order's commission.
- CSV export totals equal on-screen totals equal DB sums.
- No commission record exists for orders that are completed but unpaid, or paid but not completed.

### Phase 6 — Messaging, notifications, reviews, trust
Depends on: P3/P4.
Scope: conversations (general and order/booking-linked), realtime updates, unread counts, attachments, report/block; in-app notifications + email outbox (if provider configured); reviews with seller reply, moderation; disputes UI; badges.
Acceptance:
- Non-member cannot read or post to a conversation (RLS + API tests).
- Blocked user can't message or order from the blocker.
- Review only possible once per completed transaction, within the window.
- Synthetic reviews visibly labelled and absent from a production-mode seed.

### Phase 7 — Administration & analytics
Depends on: P1–P6.
Scope: admin dashboard (users, universities, verification, sellers, listings, orders, bookings, disputes, commission, settlements, reports, audit log, content: founders/journey/FAQ/legal), moderator scoping, seller analytics and platform analytics from views.
Acceptance:
- Every sensitive admin action writes an audit row (enumerated test).
- Moderator scoping verified for every admin screen.
- Analytics numbers match direct SQL on seeded data (test compares).

### Phase 8 — Hardening & launch readiness
Depends on: all.
Scope: performance pass, video/media optimisation, security headers/CSP, dependency audit, backup/restore drill, breach runbook, legal pages finalised by counsel, production env, monitoring, launch checklist.
Acceptance:
- Lighthouse mobile performance ≥ 85, accessibility ≥ 95 on top 10 pages.
- WCAG 2.2 AA manual audit checklist completed with no open AA failures.
- Restore from backup tested and timed.
- Legal pages approved (banner removed) — requires L-01.
- `docs/IMPLEMENTATION_STATUS.md` lists every requirement as Done/Demo/Needs-credentials with test references.
