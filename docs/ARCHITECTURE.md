# UniHub Architecture

Status: Phase 0 decisions, awaiting review. Deviations from the Master Prompt's recommended stack are listed in §9.

## 1. Shape of the system

A **modular monolith**: one Next.js application (App Router, TypeScript strict) deployed to Vercel, backed by one Supabase project (Postgres, Auth, Storage, Realtime). No microservices; nothing about the expected load (tens of universities, thousands of users) justifies them.

```
Browser ──HTTPS──▶ Next.js (Vercel)
                    ├─ React Server Components (reads)
                    ├─ Server Actions / Route Handlers (writes) ─┐
                    │     validate (Zod) → authorise → call domain service
                    └─ middleware: session refresh, security headers
                                                              │
                                  Supabase ◀──────────────────┘
                                   ├─ Postgres: tables, RLS policies,
                                   │   constraints, transactional SQL functions
                                   ├─ Auth: email/password, sessions
                                   ├─ Storage: public-media, private-docs buckets
                                   └─ Realtime: message & notification streams
```

### Code layout (Phase 1)
```
src/
  app/                      routes: (public) (auth) (account) studio/ admin/
  modules/<domain>/         one folder per domain
    schema.ts               Zod input schemas
    service.ts              server-only domain functions (call DB / RPC)
    queries.ts              read models for pages
    policy.ts               permission checks (pure functions, unit-tested)
    components/             domain UI
  lib/                      money, time, auth/session, errors, rate-limit, audit, storage
  ui/                       design-system components
supabase/
  migrations/               ordered SQL migrations (source of truth for schema)
  seed.sql                  synthetic, reproducible seed (flagged is_synthetic)
tests/  unit/ integration/ e2e/
```
Domains: `identity`, `universities`, `verification`, `catalog`, `cart`, `orders`, `bookings`, `payments`, `commission`, `messaging`, `notifications`, `reviews`, `moderation`, `content`, `analytics`, `audit`.

## 2. Request handling rules
1. Every write goes through a Server Action or Route Handler that (a) parses input with Zod, (b) loads the session from the HTTP-only cookie, (c) calls a `policy` check, (d) calls a domain service.
2. Domain services use the **user-scoped Supabase client**, so Postgres RLS is a second, independent enforcement layer.
3. Multi-row invariants (stock reservation, order transitions, booking creation, payment confirmation, commission creation, settlement allocation) are implemented as **Postgres functions** called via RPC so they run in one transaction. They check the caller's rights themselves (`auth.uid()`), lock what they change, and write `audit_logs`.
4. The service-role key is used only in server-only modules for scheduled jobs and admin tasks that RLS cannot express. It is never imported into client components (enforced with the `server-only` package and a CI grep).

## 3. Authentication and session
- Supabase Auth email/password, email confirmation required, password reset by email link. Sessions in HTTP-only, `Secure`, `SameSite=Lax` cookies via `@supabase/ssr`; refreshed in middleware.
- "Sign out other devices" uses Supabase's global sign-out scope.
- Production email requires a custom SMTP provider (Supabase's built-in sender is for development only) — credential pending (C-04).
- **Affiliation verification** is UniHub's own domain (`university_memberships`, `verification_requests`), separate from Auth's email confirmation.
  - Institutional-email path: user enters an address on a domain configured for that university → UniHub sends a 6-digit code (hashed in DB, 15-minute expiry, 5 attempts) → on success, membership `approved`, method `institutional_email`.
  - Document path: upload to the `private-docs` bucket under `verification/<user_id>/…` → moderator reviews via a 5-minute signed URL → decision with reason → audit record.

## 4. University isolation model
- Every tenant-owned row carries `university_id` (businesses, listings, orders, bookings, conversations, reviews, reports, commission records).
- Helper SQL functions: `app.is_member(university_id)` (approved membership), `app.is_moderator(university_id)`, `app.is_admin()`.
- RLS examples:
  - `listings` SELECT: `status = 'active'` and university is publicly browsable, **or** caller owns the business, **or** moderator of that university, **or** admin.
  - `orders` SELECT: caller is the buyer, or a member of the seller business, or moderator of `orders.university_id`, or admin.
  - `orders` INSERT: never directly — only via `app.place_order()`, which requires `app.is_member(listing.university_id)`.
- A buyer cannot order from a listing at another university even by forging requests: the RPC checks membership and the RLS policy blocks direct inserts. Covered by the cross-campus isolation test suite.

## 5. Order engine
- Money: `bigint` sen everywhere. Totals computed in `app.place_order(cart_id, fulfilment, payment_method, idempotency_key)`:
  1. Look up `idempotency_keys` for (user, key); return the existing order if found.
  2. Lock the cart lines' variant rows (`SELECT … FOR UPDATE`, ordered by id to avoid deadlocks).
  3. For each line, `UPDATE inventory SET on_hand = on_hand - qty WHERE variant_id = $1 AND on_hand >= qty`; if any update hits 0 rows, raise `insufficient_stock` (whole transaction rolls back).
  4. Insert `orders`, `order_items` (price snapshot), `payments` (status `pending`), `order_events` (`created`).
  5. Store the idempotency key with the order id.
- Transitions via `app.transition_order(order_id, action, reason)` using a table-driven state machine (`allowed_order_transitions(from, to, actor_role)`). Stock is restored on reject/cancel/expire in the same transaction.
- Acceptance-window expiry runs as a scheduled job (Supabase cron / pg_cron) calling the same transition function as the system actor.

## 6. Booking engine
- Availability: `availability_rules` (weekday, start_time, end_time in local time), `availability_breaks`, `availability_exceptions` (blocked date ranges or extra hours).
- Slot generation (server, TypeScript, pure and unit-tested): for a date in `Asia/Kuala_Lumpur`, intersect rules minus breaks minus exceptions minus existing active bookings, step by service duration + buffer, apply minimum notice and max days ahead. Malaysia has no DST, which removes a class of edge cases, but all instants are still stored as `timestamptz` (UTC).
- Overlap safety: `bookings` has `during tstzrange` (including buffer) and
  ```sql
  EXCLUDE USING gist (seller_business_id WITH =, during WITH &&)
    WHERE (status IN ('pending_approval','confirmed'))
  ```
  (requires `btree_gist`). Two simultaneous requests for the same slot: one commits, the other gets a constraint violation mapped to "That time was just taken — pick another slot."
- Reschedule = `UPDATE … SET during = new_range` inside `app.reschedule_booking()`, which also writes `booking_events`; the constraint is checked on update.

## 7. Payment verification
- `payments` (one per order/booking): method `cash` | `duitnow_qr_direct`, status `pending|confirmed|failed|disputed|refunded`, `amount_sen`, `refunded_sen`, `confirmed_by`, `confirmed_at`.
- `payment_evidence`: buyer-submitted reference text and/or image (private bucket). Evidence does **not** change status.
- `app.confirm_payment(payment_id)` — allowed for an owner/staff of the seller business, or admin; writes `payment_events` + audit; triggers commission evaluation.
- Disputes open a `disputes` row; payment → `disputed`; resolution by moderator/admin → `confirmed` or `refunded` (refund is recorded, not executed — UniHub moves no money).
- **Provider adapter (future):**
  ```ts
  interface PaymentProvider {
    id: string;
    createIntent(input: { paymentId: string; amountSen: bigint; currency: 'MYR'; idempotencyKey: string }): Promise<{ redirectUrl?: string; qrPayload?: string; providerRef: string }>;
    parseWebhook(req: Request): Promise<{ providerRef: string; status: 'succeeded' | 'failed' | 'refunded'; amountSen: bigint; raw: unknown }>;
    refund(input: { providerRef: string; amountSen: bigint; idempotencyKey: string }): Promise<{ providerRef: string }>;
  }
  ```
  Only `ManualConfirmationProvider` (no network calls) ships. No mock "success" provider exists outside tests.

## 8. Commission and settlement
- `commission_policies`: `rate_bps` (integer basis points), optional `category_id` / `university_id`, `effective_from`, `effective_to`. Most specific active policy wins. **No policy row exists until the founders approve a rate (D-01)**; while none exists, commission evaluation records nothing and Business Studio says "Commission not yet active".
- Policy is snapshotted onto the order/booking at placement (`commission_policy_id`, `commission_rate_bps`).
- `app.evaluate_commission(source)` runs when status becomes `completed` and payment `confirmed` (whichever happens second). Commission = `round_half_up(net_eligible_sen * rate_bps / 10000)` computed in `numeric`, stored as `bigint`. Unique on source → idempotent.
- Refund after commission → `commission_adjustments` row with negative amount; original never edited.
- `settlements` (seller pays UniHub): submitted with reference → admin confirms → `settlement_allocations` link amounts to commission records (oldest first). Outstanding = commission + adjustments − allocations, exposed as a view.
- Reconciliation report (admin): per seller, per month — gross, refunds, commission, settled, outstanding; must tie out to the line records.

## 9. Stack and versions

Checked against the npm registry on 11 Dec 2026. Final pins are set in Phase 1 with a lockfile after a compatibility build.

| Package | Latest seen | Note |
|---|---|---|
| next | 16.5.1 | App Router; requires Node ≥ 20.9 (workspace has Node 22) |
| react | 19.3.1 | |
| typescript | 7.0.2 | New major (native compiler). **Verify Next.js/ESLint/Vitest compatibility in Phase 1; fall back to the latest 5.x/6.x if tooling lags.** |
| tailwindcss | 4.3.5 | v4 uses CSS-first `@theme` config instead of `tailwind.config.js` |
| @supabase/supabase-js / @supabase/ssr | 2.120.0 / 0.12.7 | |
| supabase (CLI) | 3.6.0 | migrations, local stack, type generation |
| zod | 4.6.7 | |
| react-hook-form / @hookform/resolvers | 7.93.0 / 7.0.13 | |
| recharts | 3.11.3 | Accessible data tables shown alongside every chart |
| vitest | 5.1.2 | |
| @playwright/test | 1.65.2 | + @axe-core/playwright for accessibility checks |

**Deviation:** no ORM. Schema is plain SQL migrations (Supabase CLI) because the core guarantees — RLS, exclusion constraints, transactional functions — are SQL-native; TypeScript types are generated from the database (`supabase gen types`). Revisit only if query ergonomics become a real problem.

## 10. Cross-cutting
- **Rate limiting:** Postgres-backed fixed-window counter (`rate_limits` table + `app.hit_rate_limit(key, limit, window)`), applied to sign-in, sign-up, verification codes, checkout, messaging and uploads. Swap to a Redis adapter if traffic needs it.
- **Uploads:** client requests a signed upload URL from the server (which checks type, size and ownership); server re-validates MIME by magic bytes after upload; images re-encoded server-side (strips EXIF/GPS); max 8 MB image, 60 MB video, PDF only for documents.
- **Audit:** `audit_logs(actor_id, action, entity_type, entity_id, university_id, before, after, ip_hash, created_at)`, append-only (no UPDATE/DELETE grants).
- **Notifications:** inserted in the same transaction as the event; Realtime pushes to the client; email sent by an outbox worker (`notification_outbox`) so a failed email never rolls back an order.
- **Analytics:** SQL views/materialised views over orders, bookings and payments; no hard-coded chart values.
- **Time:** stored UTC; displayed with `Intl.DateTimeFormat('en-MY', { timeZone: 'Asia/Kuala_Lumpur' })`.
- **Observability:** structured server logs (no personal data), Vercel/Supabase logs; error tracking provider is an open decision (C-06).

## 11. Architecture decision records
| ID | Decision | Status |
|---|---|---|
| ADR-001 | Modular monolith on Next.js + Supabase | Proposed |
| ADR-002 | Plain SQL migrations, generated types, no ORM | Proposed |
| ADR-003 | Integer sen; commission in basis points; round half up | Proposed |
| ADR-004 | University is the isolation boundary; campus is a filter | Proposed |
| ADR-005 | Transactional invariants in Postgres functions; RLS as second layer | Proposed |
| ADR-006 | Manual payment confirmation ledger; provider adapter, no simulated settlement | Proposed |
| ADR-007 | Booking overlap prevented by gist exclusion constraint | Proposed |
| ADR-008 | Commission rate snapshotted at placement; adjustments never edit history | Proposed |
| ADR-009 | Postgres-backed rate limiting at launch | Proposed |
