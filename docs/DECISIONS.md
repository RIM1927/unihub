# Architecture & Product Decisions

Format: ID · decision · why · status. "Deviation" marks a change from the Master Specification's recommended stack.

| ID | Decision | Why | Status |
|---|---|---|---|
| ADR-001 | Modular monolith: one Next.js 16 (App Router) app + PostgreSQL. No microservices. | Expected load is small; one deployable unit is simpler to secure and test. | Accepted |
| ADR-002 | **Deviation:** PostgreSQL accessed through `pg` with a plain `DATABASE_URL`; Supabase is optional (it can host the database). | Supabase credentials were not available. A connection string works locally today and against Supabase Postgres (or any managed Postgres) later with no code change. | Accepted |
| ADR-003 | **Deviation:** authentication implemented in-app (scrypt password hashes, opaque session tokens stored hashed, HTTP-only cookies, email-token verification/reset) instead of Supabase Auth. | Works without hosted credentials; fully testable against the local database; no vendor lock-in. Revisit if social login or MFA is required. | Accepted |
| ADR-004 | Row-level security enforced with the **request user set per transaction** (`set_config('app.user_id', …)`) and a non-owner role `unihub_app` without BYPASSRLS. | Gives a second, independent layer behind server permission checks; proven by tests where outsiders get zero rows. It guards against query bugs, not compromised server code. | Accepted |
| ADR-005 | Plain SQL migrations (`db/migrations`) + small runner; no ORM. | Constraints, exclusion constraints, triggers and RLS are SQL-native. | Accepted |
| ADR-006 | Money in `bigint` sen; commission in basis points; round half up; exact BigInt in TypeScript and `numeric` in SQL. | No floating point anywhere in financial paths. 10,000 randomized cases cross-checked. | Accepted |
| ADR-007 | University = isolation boundary; campus = filter/pickup location. | Matches how affiliation is verified. | Accepted |
| ADR-008 | Overselling prevented by `inventory.on_hand >= 0` + conditional decrement inside one transaction with row locks; double-booking prevented by a `gist` exclusion constraint. | Database guarantees hold under concurrency (tested with 30 and 15 parallel requests). | Accepted |
| ADR-009 | Payments are a **manual confirmation ledger**; evidence never changes status; a `PaymentProvider` interface exists with only a manual implementation. | No licensed provider arrangement exists; nothing pretends to settle money. | Accepted |
| ADR-010 | Commission is a seller-owed balance; policy snapshotted at order/booking time; ledger rows immutable (triggers + revoked privileges); refunds create adjustments. | UniHub never receives cash or direct-QR funds. | Accepted |
| ADR-011 | Synthetic commission policies (`is_synthetic`) apply only outside production unless `ALLOW_SYNTHETIC_COMMISSION=1`. No commercial policy exists in seed. | Prevents a test rate becoming a commercial rate. | Accepted |
| ADR-012 | Object storage behind `putObject/getObject/deleteObject` using local disk (`STORAGE_DIR`). Private files served only via `/media/[id]` with a fresh permission check each request. | No bucket credentials available; swap the three functions for S3/Supabase Storage in production. | Accepted (prod adapter pending) |
| ADR-013 | Uploads validated by magic bytes; images re-encoded to WebP with `sharp` (strips EXIF/GPS); SVG and HTML rejected. | Safe uploads without trusting client MIME types. | Accepted |
| ADR-014 | Email through a transactional outbox; Resend HTTP adapter when configured; development mail viewer otherwise. | Never claims delivery without a provider. | Accepted (provider unverified) |
| ADR-015 | Messaging refreshes every 15 s while the tab is visible (no websockets). | Reliable without Supabase Realtime; adequate for campus messaging volume. | Accepted |
| ADR-016 | **Deviation:** React Hook Form not used. Forms are server actions with `useActionState`, Zod/explicit validation on the server. | Less client JavaScript; validation must be server-side anyway. | Accepted |
| ADR-017 | CSP with per-request nonce for scripts via `proxy.ts`; inline style attributes allowed (charts). | Strong XSS mitigation without blocking chart rendering. | Accepted |
| ADR-018 | No stock photography shipped. Media slots render typographic plates until licensed files are supplied and recorded. | Image hosts were unreachable from the build environment; inventing media or hotlinking is not allowed. | Accepted (temporary) |
| ADR-019 | Founder portraits visible only in local preview until each profile is published with consent (`FOUNDERS_PREVIEW=local-preview` for production builds run locally). | Names and consent are pending. | Accepted |
| ADR-020 | Rate limiting in Postgres (fixed window). | No Redis available; sufficient at launch scale. | Accepted |
| D-01 | Commercial commission rate | — | **Pending founders** |
| D-02 | Overdue commission handling | Proposed: reminder 14 days, pause listings 30 days | Pending |
| D-05 | Guest visibility | Implemented per university (`public_browsing`), default public | Default applied |
| D-06/07/08 | Acceptance window 12 h; review/dispute window 7 days; booking cut-off per business (default 3 h) | Configurable in admin settings / studio | Defaults applied |
