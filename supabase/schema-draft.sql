-- UniHub schema DRAFT (Phase 0). Not a migration yet.
-- Phase 1 splits this into ordered files under supabase/migrations/ and adds the full RLS policy set.
-- Validated for syntax and constraints against Postgres (PGlite) — see docs/DATABASE.md §6.
-- Conventions: uuid PKs, timestamptz in UTC, money in bigint sen, rates in integer basis points.

create extension if not exists btree_gist;
create extension if not exists citext;

create schema if not exists app;

-- ───────────────────────── Enums ─────────────────────────
create type app.membership_status as enum ('pending','approved','rejected','expired','revoked');
create type app.verification_method as enum ('institutional_email','document');
create type app.platform_role as enum ('platform_admin');
create type app.business_status as enum ('draft','submitted','approved','rejected','suspended');
create type app.listing_type as enum ('product','service_appointment','service_request');
create type app.listing_status as enum ('draft','active','paused','removed');
create type app.fulfilment_method as enum ('campus_pickup','seller_delivery','in_person','online');
create type app.order_status as enum ('pending_acceptance','accepted','preparing','ready_for_pickup','out_for_delivery','completed','rejected','cancelled','expired');
create type app.booking_status as enum ('pending_approval','confirmed','completed','no_show','declined','cancelled_by_buyer','cancelled_by_seller','expired');
create type app.request_status as enum ('open','quoted','accepted','declined','withdrawn','expired');
create type app.payment_method as enum ('cash','duitnow_qr_direct');
create type app.payment_status as enum ('pending','confirmed','failed','disputed','refunded');
create type app.settlement_status as enum ('submitted','confirmed','rejected');
create type app.report_status as enum ('open','actioned','dismissed');
create type app.dispute_status as enum ('open','resolved_buyer','resolved_seller','closed');

-- ───────────────────────── Universities ─────────────────────────
create table app.universities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  short_name text not null,
  state text,
  public_browsing boolean not null default true,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table app.university_email_domains (
  university_id uuid not null references app.universities(id) on delete cascade,
  domain citext not null,
  primary key (university_id, domain)
);

create table app.campuses (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references app.universities(id) on delete cascade,
  name text not null,
  city text,
  unique (university_id, name),
  unique (id, university_id)
);

create table app.campus_locations (           -- pickup points / service locations
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references app.campuses(id) on delete cascade,
  label text not null,
  is_active boolean not null default true
);

-- ───────────────────────── People & roles ─────────────────────────
-- profiles.id = auth.users.id (Supabase). FK added in migration where auth schema exists.
create table app.profiles (
  id uuid primary key,
  display_name text not null check (char_length(display_name) between 1 and 80),
  avatar_path text,
  browsing_university_id uuid references app.universities(id),
  is_suspended boolean not null default false,
  suspended_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table app.university_memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.profiles(id) on delete cascade,
  university_id uuid not null references app.universities(id),
  campus_id uuid references app.campuses(id),
  status app.membership_status not null default 'pending',
  method app.verification_method,
  institutional_email citext,
  approved_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, university_id)
);

create table app.verification_requests (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references app.university_memberships(id) on delete cascade,
  method app.verification_method not null,
  document_path text,                          -- private-docs bucket
  code_hash text,                              -- institutional email code (hashed)
  code_expires_at timestamptz,
  attempts int not null default 0 check (attempts between 0 and 10),
  status app.membership_status not null default 'pending',
  decision_reason text,
  reviewed_by uuid references app.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  check (method <> 'document' or document_path is not null)
);

create table app.platform_roles (
  user_id uuid not null references app.profiles(id) on delete cascade,
  role app.platform_role not null,
  granted_by uuid references app.profiles(id),
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);

create table app.campus_moderators (
  user_id uuid not null references app.profiles(id) on delete cascade,
  university_id uuid not null references app.universities(id) on delete cascade,
  granted_by uuid references app.profiles(id),
  granted_at timestamptz not null default now(),
  primary key (user_id, university_id)
);

-- ───────────────────────── Businesses & catalogue ─────────────────────────
create table app.seller_businesses (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references app.universities(id),
  owner_id uuid not null references app.profiles(id),
  slug text not null check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  bio text,
  status app.business_status not null default 'draft',
  verified_business boolean not null default false,
  duitnow_qr_path text,                        -- seller's own QR image
  booking_cancel_cutoff_minutes int not null default 180 check (booking_cancel_cutoff_minutes >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (university_id, slug),
  unique (id, university_id)
);

create table app.business_members (           -- future: staff; owner is also a row
  business_id uuid not null references app.seller_businesses(id) on delete cascade,
  user_id uuid not null references app.profiles(id) on delete cascade,
  role text not null check (role in ('owner','staff')),
  primary key (business_id, user_id)
);

create table app.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  allowed_types app.listing_type[] not null,
  sort_order int not null default 0,
  is_active boolean not null default true
);

create table app.listings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  university_id uuid not null,
  category_id uuid not null references app.categories(id),
  type app.listing_type not null,
  status app.listing_status not null default 'draft',
  title text not null check (char_length(title) between 3 and 120),
  description text not null default '',
  base_price_sen bigint check (base_price_sen >= 0),   -- null allowed for service_request
  search tsvector generated always as (to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(description,''))) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- listing must live in the same university as its business (tenant integrity)
  foreign key (business_id, university_id) references app.seller_businesses(id, university_id),
  check (type = 'service_request' or base_price_sen is not null)
);
create index listings_browse_idx on app.listings (university_id, status, category_id, created_at desc);
create index listings_search_idx on app.listings using gin (search);

create table app.product_variants (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references app.listings(id) on delete cascade,
  name text not null default 'Default',
  price_sen bigint not null check (price_sen >= 0),
  sku text,
  is_active boolean not null default true,
  unique (listing_id, name)
);

create table app.inventory (
  variant_id uuid primary key references app.product_variants(id) on delete cascade,
  on_hand int not null check (on_hand >= 0),         -- never negative: backs oversell prevention
  track_stock boolean not null default true,
  updated_at timestamptz not null default now()
);

create table app.services (
  listing_id uuid primary key references app.listings(id) on delete cascade,
  duration_minutes int not null check (duration_minutes between 5 and 600),
  buffer_minutes int not null default 0 check (buffer_minutes between 0 and 120),
  requires_approval boolean not null default false,
  location_id uuid references app.campus_locations(id),
  is_online boolean not null default false
);

create table app.availability_rules (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references app.seller_businesses(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),   -- 0 = Sunday, local time
  start_time time not null,
  end_time time not null,
  check (end_time > start_time)
);

create table app.availability_breaks (
  id uuid primary key default gen_random_uuid(),
  rule_id uuid not null references app.availability_rules(id) on delete cascade,
  start_time time not null,
  end_time time not null,
  check (end_time > start_time)
);

create table app.availability_exceptions (    -- blocked dates or extra hours
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references app.seller_businesses(id) on delete cascade,
  during tstzrange not null,
  kind text not null check (kind in ('blocked','extra_open')),
  note text
);

create table app.media_assets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references app.profiles(id),
  bucket text not null check (bucket in ('public-media','private-docs')),
  path text not null,
  mime_type text not null,
  bytes bigint not null check (bytes > 0),
  width int, height int, duration_seconds numeric,
  alt_text text,
  poster_path text,
  source_url text, creator text, licence text,   -- for platform (editorial) media; see MEDIA_MANIFEST
  is_synthetic boolean not null default false,
  created_at timestamptz not null default now(),
  unique (bucket, path)
);

create table app.listing_media (
  listing_id uuid not null references app.listings(id) on delete cascade,
  media_id uuid not null references app.media_assets(id) on delete cascade,
  position smallint not null default 0,
  primary key (listing_id, media_id)
);

-- ───────────────────────── Commission policy (needed by orders) ─────────────────────────
create table app.commission_policies (
  id uuid primary key default gen_random_uuid(),
  rate_bps int not null check (rate_bps between 0 and 5000),
  category_id uuid references app.categories(id),
  university_id uuid references app.universities(id),
  effective_from timestamptz not null,
  effective_to timestamptz,
  approved_by uuid references app.profiles(id),
  created_at timestamptz not null default now(),
  check (effective_to is null or effective_to > effective_from)
);

-- ───────────────────────── Carts & orders ─────────────────────────
create table app.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.profiles(id) on delete cascade,
  business_id uuid not null references app.seller_businesses(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, business_id)
);

create table app.cart_items (
  cart_id uuid not null references app.carts(id) on delete cascade,
  variant_id uuid not null references app.product_variants(id) on delete cascade,
  quantity int not null check (quantity between 1 and 99),
  primary key (cart_id, variant_id)
);

create table app.service_requests (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references app.listings(id),
  university_id uuid not null references app.universities(id),
  buyer_id uuid not null references app.profiles(id),
  details text not null,
  needed_by timestamptz,
  status app.request_status not null default 'open',
  quote_sen bigint check (quote_sen >= 0),
  quote_note text,
  quoted_at timestamptz,
  created_at timestamptz not null default now()
);

create table app.orders (
  id uuid primary key default gen_random_uuid(),
  public_ref text not null unique,              -- e.g. UH-7K3Q9P, shown to users
  university_id uuid not null,
  business_id uuid not null,
  buyer_id uuid not null references app.profiles(id),
  service_request_id uuid unique references app.service_requests(id),
  status app.order_status not null default 'pending_acceptance',
  fulfilment app.fulfilment_method not null check (fulfilment in ('campus_pickup','seller_delivery')),
  pickup_location_id uuid references app.campus_locations(id),
  delivery_note text,
  subtotal_sen bigint not null check (subtotal_sen >= 0),
  discount_sen bigint not null default 0 check (discount_sen >= 0),
  delivery_fee_sen bigint not null default 0 check (delivery_fee_sen >= 0),
  total_sen bigint not null check (total_sen >= 0),
  commission_policy_id uuid references app.commission_policies(id),
  commission_rate_bps int check (commission_rate_bps between 0 and 5000),
  placed_at timestamptz not null default now(),
  accept_by timestamptz not null,
  completed_at timestamptz,
  foreign key (business_id, university_id) references app.seller_businesses(id, university_id),
  check (total_sen = subtotal_sen - discount_sen + delivery_fee_sen),
  check (fulfilment <> 'campus_pickup' or pickup_location_id is not null)
);
create index orders_buyer_idx on app.orders (buyer_id, placed_at desc);
create index orders_business_idx on app.orders (business_id, status, placed_at desc);

create table app.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references app.orders(id) on delete cascade,
  variant_id uuid references app.product_variants(id),
  title_snapshot text not null,
  unit_price_sen bigint not null check (unit_price_sen >= 0),
  quantity int not null check (quantity between 1 and 99),
  line_total_sen bigint not null,
  check (line_total_sen = unit_price_sen * quantity)
);

create table app.order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references app.orders(id) on delete cascade,
  from_status app.order_status,
  to_status app.order_status not null,
  actor_id uuid references app.profiles(id),     -- null = system job
  reason text,
  created_at timestamptz not null default now()
);

create table app.allowed_order_transitions (
  from_status app.order_status not null,
  to_status app.order_status not null,
  actor text not null check (actor in ('buyer','seller','system','admin')),
  primary key (from_status, to_status, actor)
);

create table app.idempotency_keys (
  user_id uuid not null references app.profiles(id) on delete cascade,
  key text not null check (char_length(key) between 16 and 100),
  scope text not null,
  result_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, scope, key)
);

-- ───────────────────────── Bookings ─────────────────────────
create table app.bookings (
  id uuid primary key default gen_random_uuid(),
  public_ref text not null unique,
  university_id uuid not null,
  business_id uuid not null,
  listing_id uuid not null references app.listings(id),
  buyer_id uuid not null references app.profiles(id),
  status app.booking_status not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  during tstzrange not null,                     -- [starts_at, ends_at + buffer)
  price_sen bigint not null check (price_sen >= 0),
  commission_policy_id uuid references app.commission_policies(id),
  commission_rate_bps int check (commission_rate_bps between 0 and 5000),
  buyer_note text,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  foreign key (business_id, university_id) references app.seller_businesses(id, university_id),
  check (ends_at > starts_at),
  check (lower(during) = starts_at and upper(during) >= ends_at),
  -- the double-booking guard: no two active bookings for one business may overlap
  constraint bookings_no_overlap exclude using gist (business_id with =, during with &&)
    where (status in ('pending_approval','confirmed'))
);
create index bookings_buyer_idx on app.bookings (buyer_id, starts_at desc);

create table app.booking_events (
  id bigint generated always as identity primary key,
  booking_id uuid not null references app.bookings(id) on delete cascade,
  from_status app.booking_status,
  to_status app.booking_status not null,
  old_during tstzrange,
  new_during tstzrange,
  actor_id uuid references app.profiles(id),
  reason text,
  created_at timestamptz not null default now()
);

-- ───────────────────────── Payments ─────────────────────────
create table app.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid unique references app.orders(id),
  booking_id uuid unique references app.bookings(id),
  university_id uuid not null references app.universities(id),
  method app.payment_method not null,
  status app.payment_status not null default 'pending',
  amount_sen bigint not null check (amount_sen >= 0),
  refunded_sen bigint not null default 0,
  confirmed_by uuid references app.profiles(id),
  confirmed_at timestamptz,
  provider text not null default 'manual',
  provider_ref text,
  created_at timestamptz not null default now(),
  check (num_nonnulls(order_id, booking_id) = 1),
  check (refunded_sen between 0 and amount_sen),
  check (status <> 'confirmed' or (confirmed_by is not null and confirmed_at is not null))
);

create table app.payment_evidence (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references app.payments(id) on delete cascade,
  submitted_by uuid not null references app.profiles(id),
  reference_text text check (char_length(reference_text) <= 140),
  file_path text,                                -- private-docs bucket
  created_at timestamptz not null default now(),
  check (reference_text is not null or file_path is not null)
);

create table app.payment_events (
  id bigint generated always as identity primary key,
  payment_id uuid not null references app.payments(id) on delete cascade,
  from_status app.payment_status,
  to_status app.payment_status not null,
  amount_sen bigint,
  actor_id uuid references app.profiles(id),
  note text,
  created_at timestamptz not null default now()
);

create table app.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references app.payments(id),
  amount_sen bigint not null check (amount_sen > 0),
  reason text not null,
  recorded_by uuid not null references app.profiles(id),
  created_at timestamptz not null default now()
);

-- ───────────────────────── Commission & settlement ─────────────────────────
create table app.commission_records (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references app.universities(id),
  business_id uuid not null references app.seller_businesses(id),
  order_id uuid unique references app.orders(id),
  booking_id uuid unique references app.bookings(id),
  policy_id uuid not null references app.commission_policies(id),
  gross_sen bigint not null check (gross_sen >= 0),
  discount_sen bigint not null default 0 check (discount_sen >= 0),
  eligible_sen bigint not null check (eligible_sen >= 0),
  rate_bps int not null check (rate_bps between 0 and 5000),
  commission_sen bigint not null check (commission_sen >= 0),
  seller_net_sen bigint not null,
  created_at timestamptz not null default now(),
  check (num_nonnulls(order_id, booking_id) = 1),
  check (seller_net_sen = eligible_sen - commission_sen)
);

create table app.commission_adjustments (
  id uuid primary key default gen_random_uuid(),
  commission_record_id uuid not null references app.commission_records(id),
  amount_sen bigint not null check (amount_sen <> 0),   -- negative after a refund
  reason text not null,
  refund_id uuid references app.refunds(id),
  created_by uuid references app.profiles(id),
  created_at timestamptz not null default now()
);

create table app.settlements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references app.seller_businesses(id),
  amount_sen bigint not null check (amount_sen > 0),
  reference_text text not null,
  evidence_path text,
  status app.settlement_status not null default 'submitted',
  submitted_by uuid not null references app.profiles(id),
  reviewed_by uuid references app.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table app.settlement_allocations (
  settlement_id uuid not null references app.settlements(id) on delete cascade,
  commission_record_id uuid not null references app.commission_records(id),
  amount_sen bigint not null check (amount_sen > 0),
  primary key (settlement_id, commission_record_id)
);

create view app.business_commission_balance as
select b.id as business_id,
       coalesce(c.total, 0) + coalesce(a.total, 0) - coalesce(s.total, 0) as outstanding_sen
from app.seller_businesses b
left join (select business_id, sum(commission_sen) total from app.commission_records group by 1) c on c.business_id = b.id
left join (select r.business_id, sum(x.amount_sen) total from app.commission_adjustments x join app.commission_records r on r.id = x.commission_record_id group by 1) a on a.business_id = b.id
left join (select st.business_id, sum(al.amount_sen) total from app.settlement_allocations al join app.settlements st on st.id = al.settlement_id where st.status = 'confirmed' group by 1) s on s.business_id = b.id;

-- ───────────────────────── Messaging ─────────────────────────
create table app.conversations (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references app.universities(id),
  business_id uuid not null references app.seller_businesses(id),
  buyer_id uuid not null references app.profiles(id),
  order_id uuid references app.orders(id),
  booking_id uuid references app.bookings(id),
  listing_id uuid references app.listings(id),
  last_message_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index conversations_general_uq on app.conversations (business_id, buyer_id)
  where order_id is null and booking_id is null;

create table app.conversation_reads (
  conversation_id uuid not null references app.conversations(id) on delete cascade,
  user_id uuid not null references app.profiles(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create table app.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references app.conversations(id) on delete cascade,
  sender_id uuid not null references app.profiles(id),
  body text check (char_length(body) <= 4000),
  attachment_media_id uuid references app.media_assets(id),
  is_hidden boolean not null default false,       -- moderation
  created_at timestamptz not null default now(),
  check (body is not null or attachment_media_id is not null)
);
create index messages_conv_idx on app.messages (conversation_id, created_at);

create table app.blocks (
  blocker_id uuid not null references app.profiles(id) on delete cascade,
  blocked_id uuid not null references app.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

-- ───────────────────────── Reviews, favourites, notifications ─────────────────────────
create table app.reviews (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references app.universities(id),
  business_id uuid not null references app.seller_businesses(id),
  author_id uuid not null references app.profiles(id),
  order_id uuid unique references app.orders(id),        -- one review per transaction
  booking_id uuid unique references app.bookings(id),
  rating smallint not null check (rating between 1 and 5),
  body text check (char_length(body) <= 2000),
  seller_reply text check (char_length(seller_reply) <= 1000),
  is_hidden boolean not null default false,
  hidden_reason text,
  is_synthetic boolean not null default false,          -- demo data must be labelled
  created_at timestamptz not null default now(),
  check (num_nonnulls(order_id, booking_id) = 1)
);

create table app.favourites (
  user_id uuid not null references app.profiles(id) on delete cascade,
  listing_id uuid not null references app.listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);

create table app.saved_businesses (
  user_id uuid not null references app.profiles(id) on delete cascade,
  business_id uuid not null references app.seller_businesses(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, business_id)
);

create table app.recently_viewed (
  user_id uuid not null references app.profiles(id) on delete cascade,
  listing_id uuid not null references app.listings(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);

create table app.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.profiles(id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  link_path text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on app.notifications (user_id, read_at, created_at desc);

create table app.notification_outbox (
  id bigint generated always as identity primary key,
  notification_id uuid not null references app.notifications(id) on delete cascade,
  channel text not null check (channel in ('email')),
  attempts int not null default 0,
  sent_at timestamptz,
  last_error text
);

-- ───────────────────────── Trust & safety ─────────────────────────
create table app.reports (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references app.universities(id),
  reporter_id uuid not null references app.profiles(id),
  target_type text not null check (target_type in ('listing','business','review','message','user')),
  target_id uuid not null,
  reason text not null,
  note text,
  status app.report_status not null default 'open',
  handled_by uuid references app.profiles(id),
  handled_at timestamptz,
  created_at timestamptz not null default now()
);

create table app.disputes (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references app.universities(id),
  opened_by uuid not null references app.profiles(id),
  order_id uuid references app.orders(id),
  booking_id uuid references app.bookings(id),
  payment_id uuid references app.payments(id),
  reason text not null,
  status app.dispute_status not null default 'open',
  resolution_note text,
  resolved_by uuid references app.profiles(id),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  check (num_nonnulls(order_id, booking_id) = 1)
);

create table app.support_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references app.profiles(id),
  email citext,
  subject text not null,
  body text not null,
  status text not null default 'open' check (status in ('open','answered','closed')),
  created_at timestamptz not null default now()
);

-- ───────────────────────── Content ─────────────────────────
create table app.founder_profiles (
  id uuid primary key default gen_random_uuid(),
  slot smallint not null unique check (slot between 1 and 12),
  full_name text,                 -- PENDING: null until confirmed by the founder
  position text,
  biography text,
  contribution text,
  linkedin_url text check (linkedin_url is null or linkedin_url ~ '^https://([a-z]{2,3}\.)?linkedin\.com/'),
  portrait_path text not null,
  is_published boolean not null default false,
  confirmed_by uuid references app.profiles(id),
  updated_at timestamptz not null default now(),
  check (not is_published or (full_name is not null and position is not null and biography is not null))
);

create table app.journey_entries (            -- hackathon journey
  id uuid primary key default gen_random_uuid(),
  occurred_on date,
  title text not null,
  body text,
  award text,
  award_verified boolean not null default false,
  verification_source_url text,
  is_published boolean not null default false,
  check (award is null or not is_published or award_verified)  -- unverified awards can't be published
);

-- ───────────────────────── Audit & rate limiting ─────────────────────────
create table app.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity_type text not null,
  entity_id text,
  university_id uuid,
  before jsonb,
  after jsonb,
  ip_hash text,
  created_at timestamptz not null default now()
);
create index audit_entity_idx on app.audit_logs (entity_type, entity_id, created_at desc);

create table app.rate_limits (
  key text not null,
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (key, window_start)
);

-- ───────────────────────── Helper functions ─────────────────────────
-- In Supabase, auth.uid() returns the caller. Policies use these helpers.
create or replace function app.is_admin() returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.platform_roles where user_id = auth.uid() and role = 'platform_admin');
$$;

create or replace function app.is_member(u uuid) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.university_memberships m
                 join app.profiles p on p.id = m.user_id
                 where m.user_id = auth.uid() and m.university_id = u
                   and m.status = 'approved' and (m.expires_at is null or m.expires_at > now())
                   and not p.is_suspended);
$$;

create or replace function app.is_moderator(u uuid) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.campus_moderators where user_id = auth.uid() and university_id = u);
$$;

create or replace function app.is_business_member(b uuid) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.business_members where business_id = b and user_id = auth.uid());
$$;

create or replace function app.commission_sen(eligible_sen bigint, rate_bps int) returns bigint
language sql immutable as $$
  -- round half up, computed exactly in numeric
  select floor((eligible_sen::numeric * rate_bps) / 10000 + 0.5)::bigint;
$$;

-- ───────────────────────── RLS (representative subset; full set in Phase 1) ─────────────────────────
alter table app.listings enable row level security;
alter table app.orders enable row level security;
alter table app.bookings enable row level security;
alter table app.messages enable row level security;
alter table app.conversations enable row level security;
alter table app.verification_requests enable row level security;
alter table app.audit_logs enable row level security;

create policy listings_read on app.listings for select using (
  (status = 'active' and exists (select 1 from app.universities u where u.id = university_id and u.is_active and (u.public_browsing or app.is_member(u.id))))
  or app.is_business_member(business_id) or app.is_moderator(university_id) or app.is_admin()
);
create policy listings_write on app.listings for all
  using (app.is_business_member(business_id))
  with check (app.is_business_member(business_id) and app.is_member(university_id));

create policy orders_read on app.orders for select using (
  buyer_id = auth.uid() or app.is_business_member(business_id) or app.is_moderator(university_id) or app.is_admin()
);
-- no insert/update policy on orders: writes only through security-definer functions

create policy bookings_read on app.bookings for select using (
  buyer_id = auth.uid() or app.is_business_member(business_id) or app.is_moderator(university_id) or app.is_admin()
);

create policy conversations_read on app.conversations for select using (
  buyer_id = auth.uid() or app.is_business_member(business_id) or app.is_admin()
);
create policy messages_read on app.messages for select using (
  exists (select 1 from app.conversations c where c.id = conversation_id
          and (c.buyer_id = auth.uid() or app.is_business_member(c.business_id) or app.is_admin()))
);
create policy messages_send on app.messages for insert with check (
  sender_id = auth.uid() and exists (
    select 1 from app.conversations c where c.id = conversation_id
      and (c.buyer_id = auth.uid() or app.is_business_member(c.business_id))
      and app.is_member(c.university_id))
);

create policy verification_read on app.verification_requests for select using (
  exists (select 1 from app.university_memberships m where m.id = membership_id
          and (m.user_id = auth.uid() or app.is_moderator(m.university_id) or app.is_admin()))
);

create policy audit_read on app.audit_logs for select using (
  app.is_admin() or (university_id is not null and app.is_moderator(university_id))
);
-- audit_logs: no update/delete policies, and UPDATE/DELETE revoked from all app roles in the migration.
