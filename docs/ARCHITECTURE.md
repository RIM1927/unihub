# UniHub Architecture

As built (December 2026). Decisions and deviations: `docs/DECISIONS.md`.

## System diagram

```
                ┌──────────────────────────── Next.js 16 (Node runtime) ─────────────────────────────┐
 Browser ──────▶│ proxy.ts        CSP nonce, security headers (no auth logic)                          │
  (HTML forms,  │ app/**          React Server Components: pages read via read({userId}, …)           │
   server       │ actions/**      'use server' actions → authed() → validate → service                 │
   actions)     │ app/**/route.ts media (access-checked), CSV exports, cron, search, messages/new       │
                │ server/**       domain services (pure TS, take a Db client + Actor)                  │
                │ lib/**          db (pool, tx with RLS context), session, money, time, crypto         │
                └───────────────┬───────────────────────────────────────────────┬──────────────────────┘
                                │ pg (role unihub_app, RLS enforced)             │ fs / S3 adapter
                        ┌───────▼────────┐                               ┌───────▼────────┐
                        │ PostgreSQL 16  │  constraints, exclusion,      │ Object storage │
                        │ schema app     │  triggers, RLS policies       │ public/private │
                        └────────────────┘                               └────────────────┘
```

## Request lifecycle (writes)
1. A form posts to a server action (`src/actions/*.ts`).
2. `authed()` loads the session (HTTP-only cookie → hashed token lookup), applies rate limits, and opens **one transaction** with `app.user_id` set for row-level security.
3. The action parses input (Zod or explicit helpers) and calls a domain service in `src/server/*`.
4. The service checks permissions (`assertCan`, `assertCanTransact`, business membership), locks rows it changes, writes events/audit/notifications in the same transaction.
5. Any error rolls back everything; users see a safe message (`AppError`), internals are logged server-side.

## Domain services (`src/server`)
| Module | Responsibility |
|---|---|
| `actor.ts` | Loads the actor (roles → permission grants scoped by university, memberships, businesses); pure permission helpers |
| `auth.ts` | Register, email tokens, login, sessions, password reset/change, revocation |
| `universities.ts` | Directory, institutional-email and document verification, review, retention purge |
| `businesses.ts`, `listings.ts` | Seller onboarding, storefront, pickup points, hours/breaks/blocked dates, listings, variants, stock, media, moderation |
| `catalog.ts` | Public marketplace queries (parameterised builder, pagination) |
| `orders.ts` | Cart, idempotent checkout with stock reservation, table-driven order state machine, expiry job |
| `slots.ts`, `bookings.ts` | Pure slot generation in Asia/Kuala_Lumpur; booking create/approve/decline/cancel/complete/no-show/reschedule |
| `requests.ts` | Request → quote → accept → order |
| `payments.ts` | Manual confirmation ledger, evidence, refunds, disputes, provider interface |
| `commission.ts` | Policy resolution, commission evaluation, refund adjustments, settlements, reconciliation |
| `messaging.ts`, `notify.ts`, `email.ts` | Conversations/members/messages/blocks; notifications with preferences; email outbox |
| `reviews.ts`, `reports.ts` | Eligible reviews, replies, moderation; reports queue |
| `admin.ts`, `analytics.ts` | Users, roles, universities, categories, content, settings; seller and campus analytics |
| `storage.ts`, `audit.ts`, `rate-limit.ts` | Upload validation + storage adapter; append-only audit; Postgres rate limiter |

## Order engine
Checkout (`placeOrder`) in one transaction: advisory lock on the idempotency key → existing order returned if the key was used → load seller and validate fulfilment/payment options → lock inventory rows in id order → conditional decrement per line (`… where on_hand >= qty`) → compute totals from DB prices → insert order, items, delivery, payment (`pending`), event, stock adjustments, idempotency key → clear cart → notify seller. Transitions follow `ORDER_TRANSITIONS` (actor-specific); reject/cancel/expire release stock and fail a pending payment; completion evaluates commission.

## Booking engine
Slots are generated from working hours minus breaks, blocked dates, minimum notice, horizon and **occupied ranges from `app.busy_ranges()`** (a security-definer function that exposes times only, so buyers never read each other's bookings). The requested start must be one of the generated slots; the `bookings_no_overlap` exclusion constraint is the final guard (including buffer time). Reschedules move the range under the same constraint.

## Payments, commission, settlement
See `docs/FINANCIAL_SYSTEM.md`.

## University isolation
Every tenant row has `university_id` (composite FKs keep listings/orders/bookings in their business's university). Transactions require `assertCanTransact` (email verified, not suspended, approved membership). Moderator permissions are granted per university; admin queries are filtered by `scopeFor()`, and RLS hides other universities' private rows.

## Front end
Server components render everything; client components only for forms (`useActionState`), video control, charts, filter collapse and message refresh. Design system in `src/app/globals.css` (Tailwind v4 `@theme` tokens) and `docs/DESIGN_SYSTEM.md`.

## Jobs
`GET /api/cron` (Bearer `CRON_SECRET`): expire stale orders and booking requests, deliver email outbox, purge decided verification documents after 30 days, prune rate-limit rows.

## Versions (from `package-lock.json`)
Next 16.5.1 · React 19.3.1 · TypeScript 5.9.3 (7.x deliberately not adopted yet) · Tailwind 4.3.5 · pg 8.23 · Zod 4.6 · Recharts 3.11 · sharp 0.35 · Vitest 5.1 · Playwright 1.65 · ESLint 9 + eslint-config-next 16.5.1. Node ≥ 20.9 (developed on 22).
