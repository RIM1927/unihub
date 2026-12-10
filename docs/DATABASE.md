# UniHub Database

Engine: PostgreSQL 16. **As built:** ordered migrations in `db/migrations/` (`0001_core`, `0002_rls_and_grants`, `0003_reference_data`, `0004_busy_ranges`) applied by `scripts/migrate.mjs`; synthetic seed `scripts/seed.mjs`. The Phase 0 draft (`supabase/schema-draft.sql`) is kept for history.

Additions since the draft: `users`, `sessions`, `email_tokens`, `email_outbox` (in-app auth), `roles`/`permissions`/`role_permissions`/`user_roles` (scoped RBAC), `conversation_members`, `order_deliveries`, `refund_requests`, `stock_adjustments`, `business_pickup_points`, `working_hours`/`working_breaks`/`blocked_dates`/`booking_settings`, `notification_preferences`, `app_settings`, `hackathon_entries`, `support_requests`. Append-only triggers on `audit_logs`, `order_events`, `payment_events`, `commission_records`, `commission_adjustments`, `refunds`. `app.busy_ranges()` exposes occupied booking times without identities. A trigger keeps listing rating aggregates current.

## 1. Conventions
- All app tables in schema `app`; Supabase `auth` owns credentials. `app.profiles.id` = `auth.users.id`.
- `uuid` primary keys (`gen_random_uuid()`); append-only event/log tables use `bigint identity`.
- Timestamps `timestamptz`, stored UTC, displayed in Asia/Kuala_Lumpur.
- **Money:** `bigint` **sen** (RM 1.00 = 100). Never `float`, never `numeric` in application code paths. Commission rates in integer **basis points** (5% = 500). Commission maths in SQL `numeric`, rounded half-up to whole sen.
- Status columns are Postgres enums; transitions go through functions and are logged to `*_events` tables.
- Demo/seed content carries `is_synthetic = true` where the table can be shown publicly (reviews, media).

## 2. Entity map

```
universities ─┬─< campuses ─< campus_locations
              ├─< university_email_domains
              ├─< university_memberships >─ profiles ─< platform_roles
              │        └─< verification_requests        └─< campus_moderators >─ universities
              └─< seller_businesses ─< business_members >─ profiles
                       ├─< listings ─┬─< product_variants ─ inventory
                       │             ├─ services
                       │             ├─< listing_media >─ media_assets
                       │             └─< service_requests
                       ├─< availability_rules ─< availability_breaks
                       ├─< availability_exceptions
                       ├─< carts ─< cart_items >─ product_variants
                       ├─< orders ─┬─< order_items
                       │           ├─< order_events
                       │           └── payments ─┬─< payment_evidence
                       ├─< bookings ─< booking_events └─< payment_events, refunds
                       │        └── payments
                       ├─< commission_records ─< commission_adjustments
                       │        └─< settlement_allocations >─ settlements
                       ├─< conversations ─< messages, conversation_reads
                       └─< reviews
profiles ─< favourites, saved_businesses, recently_viewed, notifications ─< notification_outbox
reports, disputes, support_requests, audit_logs, rate_limits, idempotency_keys
founder_profiles, journey_entries, categories, commission_policies, allowed_order_transitions
```

## 3. Key integrity rules (enforced in the database)

| Rule | Mechanism |
|---|---|
| Listing, order and booking belong to the same university as their business | Composite FK `(business_id, university_id) → seller_businesses(id, university_id)` |
| Stock never negative | `inventory.on_hand >= 0` check; reservation uses `… where on_hand >= qty` and fails the checkout on 0 rows |
| No overlapping active bookings per business | `EXCLUDE USING gist (business_id WITH =, during WITH &&) WHERE status IN ('pending_approval','confirmed')` |
| Order totals are internally consistent | `check (total_sen = subtotal_sen - discount_sen + delivery_fee_sen)`; line totals `= unit × qty` |
| One payment per order or booking | `unique(order_id)`, `unique(booking_id)`, `num_nonnulls(...) = 1` |
| Confirmed payment has a confirmer | `check (status <> 'confirmed' or (confirmed_by and confirmed_at not null))` |
| One commission record per transaction | `unique(order_id)`, `unique(booking_id)` on `commission_records` |
| One review per transaction | `unique(order_id)`, `unique(booking_id)` on `reviews` |
| Duplicate checkout prevented | `idempotency_keys` PK `(user_id, scope, key)` |
| Founder profile can't publish with missing details | check on `founder_profiles` |
| Unverified award can't be published | check on `journey_entries` |
| One general conversation per buyer–business pair | partial unique index |

## 4. Isolation and RLS
The app connects as `unihub_app` (not owner, no BYPASSRLS) and sets `app.user_id` per transaction. RLS is enabled on orders, order items/events/deliveries, bookings and events, service requests, payments and evidence/events/refund requests, commission records, settlements, conversations, conversation members, messages, notifications, verification requests, carts and cart items. Helpers (`security definer`, fixed `search_path`): `app.current_user_id()`, `app.is_admin()`, `app.is_moderator(u)`, `app.is_business_member(b)`, `app.is_conversation_member(c)`, `app.is_staff_for(u)`. Public catalogue tables (listings, businesses, categories, universities) have no RLS; their visibility is enforced in queries. Writes to orders, bookings, payments, commission and settlements have **no direct insert/update policies**; they happen only inside transactional functions that perform their own checks. The draft file includes a representative policy subset; the full matrix (table × role × operation) is a Phase 1 deliverable with a test for every cell.

## 5. Indexes (initial)
Browse `(university_id, status, category_id, created_at desc)`; full-text `gin(search)`; orders by buyer and by business+status; bookings by buyer; messages by conversation+time; notifications by user+unread; audit by entity. Re-check with `EXPLAIN ANALYZE` on seeded data in Phase 2.

## 6. Verification performed (Phase 0)
`tests/db/schema-draft.check.mjs` loads the draft into PGlite 0.6.3 (Postgres in Node, with `btree_gist` and `citext`) and asserts 20 behaviours. Result on 11 Dec 2026: **20 passed, 0 failed.** Covered: schema loads; cross-university listing rejected; negative stock rejected; conditional decrement reports 0 rows; overlapping booking rejected; back-to-back booking allowed; cancelled booking frees the slot; reschedule into an occupied slot rejected; five commission rounding cases; inconsistent order total rejected; orphan payment rejected; unpublishable founder and unverified award rejected; synthetic-review flag present.

Not yet verified: RLS behaviour (needs Supabase's role setup — Phase 1 with the Supabase CLI local stack), concurrency under parallel sessions (Phase 2/3 integration tests), query plans.

## 7. Retention (pending legal review, L-03)
Verification documents: delete 30 days after decision. Payment evidence: keep 24 months. Messages: keep while account active. Audit logs: keep 7 years for financial actions. All values are proposals.
