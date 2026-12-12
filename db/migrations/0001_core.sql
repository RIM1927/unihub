-- UniHub core schema. Money = bigint sen. Rates = integer basis points. Times = timestamptz (UTC).
create extension if not exists btree_gist;
create extension if not exists citext;
create extension if not exists pgcrypto;

create schema if not exists app;

-- ── Enums ──────────────────────────────────────────────────────────────
create type app.membership_status as enum ('pending','approved','rejected','expired','revoked');
create type app.verification_method as enum ('institutional_email','document');
create type app.business_status as enum ('draft','submitted','approved','rejected','suspended');
create type app.listing_type as enum ('product','service_appointment','service_request');
create type app.listing_status as enum ('draft','active','paused','removed');
create type app.order_status as enum ('pending_acceptance','accepted','preparing','ready_for_pickup','out_for_delivery','completed','rejected','cancelled','expired');
create type app.booking_status as enum ('pending_approval','confirmed','completed','no_show','declined','cancelled_by_buyer','cancelled_by_seller','expired');
create type app.request_status as enum ('open','quoted','accepted','declined','withdrawn','expired');
create type app.payment_method as enum ('cash','duitnow_qr_direct');
create type app.payment_status as enum ('pending','confirmed','failed','disputed','refunded');
create type app.refund_request_status as enum ('requested','approved','rejected');
create type app.settlement_status as enum ('submitted','confirmed','rejected');
create type app.report_status as enum ('open','actioned','dismissed');
create type app.dispute_status as enum ('open','resolved_buyer','resolved_seller','closed');

-- ── Settings ───────────────────────────────────────────────────────────
create table app.app_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid,
  updated_at timestamptz not null default now()
);

-- ── Universities ───────────────────────────────────────────────────────
create table app.universities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  short_name text not null,
  state text,
  public_browsing boolean not null default true,
  is_active boolean not null default false,
  is_example boolean not null default true,      -- directory example, no partnership implied
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table app.university_email_domains (
  university_id uuid not null references app.universities(id) on delete cascade,
  domain citext not null check (domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
  primary key (university_id, domain)
);

create table app.campuses (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references app.universities(id) on delete cascade,
  name text not null,
  city text,
  is_active boolean not null default true,
  unique (university_id, name),
  unique (id, university_id)
);

-- ── Identity ───────────────────────────────────────────────────────────
create table app.users (
  id uuid primary key default gen_random_uuid(),
  email citext not null unique,
  password_hash text not null,
  email_verified_at timestamptz,
  is_suspended boolean not null default false,
  suspended_reason text,
  last_login_at timestamptz,
  created_at timestamptz not null default now()
);

create table app.profiles (
  id uuid primary key references app.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 80),
  phone text,
  avatar_media_id uuid,
  browsing_university_id uuid references app.universities(id),
  is_synthetic boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table app.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.users(id) on delete cascade,
  token_hash text not null unique,
  user_agent text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create index sessions_user_idx on app.sessions (user_id) where revoked_at is null;

create table app.email_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.users(id) on delete cascade,
  purpose text not null check (purpose in ('verify_email','reset_password')),
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create table app.email_outbox (
  id bigint generated always as identity primary key,
  to_email citext not null,
  subject text not null,
  body_text text not null,
  provider text,
  sent_at timestamptz,
  error text,
  created_at timestamptz not null default now()
);

-- ── Roles & permissions ────────────────────────────────────────────────
create table app.roles (
  code text primary key,
  description text not null,
  is_scoped boolean not null              -- true = must be bound to a university
);

create table app.permissions (
  code text primary key,
  description text not null
);

create table app.role_permissions (
  role_code text not null references app.roles(code) on delete cascade,
  permission_code text not null references app.permissions(code) on delete cascade,
  primary key (role_code, permission_code)
);

create table app.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.users(id) on delete cascade,
  role_code text not null references app.roles(code),
  university_id uuid references app.universities(id) on delete cascade,
  granted_by uuid references app.users(id),
  granted_at timestamptz not null default now()
);
create unique index user_roles_uq on app.user_roles (user_id, role_code, coalesce(university_id, '00000000-0000-0000-0000-000000000000'::uuid));

-- ── Memberships & verification ─────────────────────────────────────────
create table app.university_memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.users(id) on delete cascade,
  university_id uuid not null references app.universities(id),
  campus_id uuid references app.campuses(id),
  status app.membership_status not null default 'pending',
  method app.verification_method,
  institutional_email citext,
  approved_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, university_id)
);

create table app.verification_requests (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references app.university_memberships(id) on delete cascade,
  user_id uuid not null references app.users(id) on delete cascade,
  university_id uuid not null references app.universities(id),
  method app.verification_method not null,
  document_media_id uuid,
  institutional_email citext,
  code_hash text,
  code_expires_at timestamptz,
  attempts int not null default 0 check (attempts between 0 and 10),
  status app.membership_status not null default 'pending',
  decision_reason text,
  reviewed_by uuid references app.users(id),
  reviewed_at timestamptz,
  document_deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create index verification_queue_idx on app.verification_requests (university_id, status, created_at);

-- ── Media ──────────────────────────────────────────────────────────────
create table app.media_assets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references app.users(id) on delete set null,
  visibility text not null check (visibility in ('public','private')),
  storage_key text not null unique,
  mime_type text not null,
  bytes bigint not null check (bytes > 0),
  width int, height int,
  alt_text text,
  purpose text not null,
  is_synthetic boolean not null default false,
  created_at timestamptz not null default now()
);
alter table app.profiles add constraint profiles_avatar_fk foreign key (avatar_media_id) references app.media_assets(id) on delete set null;
alter table app.verification_requests add constraint vr_doc_fk foreign key (document_media_id) references app.media_assets(id) on delete set null;

-- ── Categories & businesses ────────────────────────────────────────────
create table app.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  allowed_types app.listing_type[] not null,
  sort_order int not null default 0,
  is_active boolean not null default true
);

create table app.seller_businesses (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references app.universities(id),
  owner_id uuid not null references app.users(id),
  primary_category_id uuid references app.categories(id),
  slug text not null check (slug ~ '^[a-z0-9-]+$'),
  name text not null check (char_length(name) between 2 and 80),
  description text not null default '',
  logo_media_id uuid references app.media_assets(id) on delete set null,
  cover_media_id uuid references app.media_assets(id) on delete set null,
  duitnow_qr_media_id uuid references app.media_assets(id) on delete set null,
  contact_preference text not null default 'in_app' check (contact_preference in ('in_app','in_app_and_phone')),
  contact_phone text,
  accepts_cash boolean not null default true,
  accepts_duitnow boolean not null default false,
  offers_pickup boolean not null default true,
  offers_delivery boolean not null default false,
  delivery_fee_sen bigint not null default 0 check (delivery_fee_sen between 0 and 1000),
  delivery_note text,
  booking_cancel_cutoff_minutes int not null default 180 check (booking_cancel_cutoff_minutes between 0 and 10080),
  status app.business_status not null default 'draft',
  status_reason text,
  verified_business boolean not null default false,
  approved_at timestamptz,
  is_synthetic boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (university_id, slug),
  unique (id, university_id),
  check (accepts_cash or accepts_duitnow),
  check (offers_pickup or offers_delivery)
);

create table app.business_members (
  business_id uuid not null references app.seller_businesses(id) on delete cascade,
  user_id uuid not null references app.users(id) on delete cascade,
  role text not null check (role in ('owner','staff')),
  primary key (business_id, user_id)
);

create table app.business_pickup_points (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references app.seller_businesses(id) on delete cascade,
  campus_id uuid references app.campuses(id),
  label text not null check (char_length(label) between 2 and 120),
  is_active boolean not null default true
);

-- ── Listings ───────────────────────────────────────────────────────────
create table app.listings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  university_id uuid not null,
  category_id uuid not null references app.categories(id),
  type app.listing_type not null,
  status app.listing_status not null default 'draft',
  slug text not null check (slug ~ '^[a-z0-9-]+$'),
  title text not null check (char_length(title) between 3 and 120),
  description text not null default '' check (char_length(description) <= 5000),
  base_price_sen bigint check (base_price_sen >= 0),
  price_note text,
  removed_reason text,
  rating_avg numeric(3,2),
  rating_count int not null default 0,
  is_synthetic boolean not null default false,
  search tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(title,'')), 'A') ||
    setweight(to_tsvector('simple', coalesce(description,'')), 'B')) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (business_id, university_id) references app.seller_businesses(id, university_id) on delete cascade,
  unique (business_id, slug),
  check (type = 'service_request' or base_price_sen is not null)
);
create index listings_browse_idx on app.listings (university_id, status, category_id, created_at desc);
create index listings_search_idx on app.listings using gin (search);
create index listings_business_idx on app.listings (business_id, status);

create table app.listing_media (
  listing_id uuid not null references app.listings(id) on delete cascade,
  media_id uuid not null references app.media_assets(id) on delete cascade,
  position smallint not null default 0,
  primary key (listing_id, media_id)
);

create table app.product_variants (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references app.listings(id) on delete cascade,
  name text not null default 'Standard' check (char_length(name) between 1 and 60),
  price_sen bigint not null check (price_sen >= 0 and price_sen <= 10000000),
  is_active boolean not null default true,
  sort_order int not null default 0,
  unique (listing_id, name)
);

create table app.inventory (
  variant_id uuid primary key references app.product_variants(id) on delete cascade,
  on_hand int not null check (on_hand >= 0),
  updated_at timestamptz not null default now()
);

create table app.stock_adjustments (
  id bigint generated always as identity primary key,
  variant_id uuid not null references app.product_variants(id) on delete cascade,
  delta int not null check (delta <> 0),
  reason text not null check (reason in ('restock','correction','order_reserved','order_released')),
  order_id uuid,
  actor_id uuid references app.users(id),
  created_at timestamptz not null default now()
);

create table app.services (
  listing_id uuid primary key references app.listings(id) on delete cascade,
  duration_minutes int not null check (duration_minutes between 10 and 480),
  buffer_minutes int not null default 0 check (buffer_minutes between 0 and 120),
  requires_approval boolean not null default false,
  location_label text,
  is_online boolean not null default false
);

-- Weekly working hours (local Asia/Kuala_Lumpur wall time)
create table app.working_hours (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references app.seller_businesses(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),   -- 0 = Sunday
  start_time time not null,
  end_time time not null,
  check (end_time > start_time)
);
create index working_hours_biz_idx on app.working_hours (business_id, weekday);

create table app.working_breaks (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references app.seller_businesses(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  label text,
  check (end_time > start_time)
);

create table app.blocked_dates (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references app.seller_businesses(id) on delete cascade,
  starts_on date not null,
  ends_on date not null,
  note text,
  check (ends_on >= starts_on)
);

create table app.booking_settings (
  business_id uuid primary key references app.seller_businesses(id) on delete cascade,
  min_notice_minutes int not null default 120 check (min_notice_minutes between 0 and 10080),
  max_days_ahead int not null default 30 check (max_days_ahead between 1 and 120),
  slot_step_minutes int not null default 30 check (slot_step_minutes in (15,30,60))
);

-- ── Commission policy (snapshotted onto orders/bookings) ──────────────
create table app.commission_policies (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  rate_bps int not null check (rate_bps between 0 and 5000),
  category_id uuid references app.categories(id),
  university_id uuid references app.universities(id),
  effective_from timestamptz not null,
  effective_to timestamptz,
  is_synthetic boolean not null default false,   -- development-only policy; ignored in production
  created_by uuid references app.users(id),
  created_at timestamptz not null default now(),
  check (effective_to is null or effective_to > effective_from)
);

-- ── Carts & orders ─────────────────────────────────────────────────────
create table app.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.users(id) on delete cascade,
  business_id uuid not null references app.seller_businesses(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, business_id)
);

create table app.cart_items (
  cart_id uuid not null references app.carts(id) on delete cascade,
  variant_id uuid not null references app.product_variants(id) on delete cascade,
  quantity int not null check (quantity between 1 and 20),
  primary key (cart_id, variant_id)
);

create table app.service_requests (
  id uuid primary key default gen_random_uuid(),
  public_ref text not null unique,
  listing_id uuid not null references app.listings(id),
  business_id uuid not null,
  university_id uuid not null,
  buyer_id uuid not null references app.users(id),
  details text not null check (char_length(details) between 10 and 2000),
  needed_by date,
  status app.request_status not null default 'open',
  quote_sen bigint check (quote_sen > 0 and quote_sen <= 10000000),
  quote_note text,
  quoted_at timestamptz,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (business_id, university_id) references app.seller_businesses(id, university_id),
  check (status not in ('quoted','accepted') or quote_sen is not null)
);

create table app.orders (
  id uuid primary key default gen_random_uuid(),
  public_ref text not null unique,
  university_id uuid not null,
  business_id uuid not null,
  buyer_id uuid not null references app.users(id),
  service_request_id uuid unique references app.service_requests(id),
  status app.order_status not null default 'pending_acceptance',
  fulfilment text not null check (fulfilment in ('campus_pickup','seller_delivery')),
  pickup_point_id uuid references app.business_pickup_points(id),
  subtotal_sen bigint not null check (subtotal_sen >= 0),
  discount_sen bigint not null default 0 check (discount_sen >= 0),
  delivery_fee_sen bigint not null default 0 check (delivery_fee_sen >= 0),
  total_sen bigint not null check (total_sen >= 0),
  buyer_note text check (char_length(buyer_note) <= 500),
  commission_policy_id uuid references app.commission_policies(id),
  commission_rate_bps int check (commission_rate_bps between 0 and 5000),
  placed_at timestamptz not null default now(),
  accept_by timestamptz not null,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  foreign key (business_id, university_id) references app.seller_businesses(id, university_id),
  check (total_sen = subtotal_sen - discount_sen + delivery_fee_sen),
  check (discount_sen <= subtotal_sen),
  check (fulfilment <> 'campus_pickup' or pickup_point_id is not null)
);
create index orders_buyer_idx on app.orders (buyer_id, placed_at desc);
create index orders_business_idx on app.orders (business_id, status, placed_at desc);
create index orders_university_idx on app.orders (university_id, placed_at desc);

create table app.order_deliveries (
  order_id uuid primary key references app.orders(id) on delete cascade,
  location_text text not null check (char_length(location_text) between 3 and 200),
  contact_note text
);

create table app.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references app.orders(id) on delete cascade,
  listing_id uuid references app.listings(id),
  variant_id uuid references app.product_variants(id),
  title_snapshot text not null,
  variant_snapshot text,
  unit_price_sen bigint not null check (unit_price_sen >= 0),
  quantity int not null check (quantity between 1 and 20),
  line_total_sen bigint not null,
  check (line_total_sen = unit_price_sen * quantity)
);
create index order_items_order_idx on app.order_items (order_id);

create table app.order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references app.orders(id) on delete cascade,
  from_status app.order_status,
  to_status app.order_status not null,
  actor_id uuid references app.users(id),
  actor_role text not null check (actor_role in ('buyer','seller','system','admin')),
  reason text,
  created_at timestamptz not null default now()
);
create index order_events_order_idx on app.order_events (order_id, created_at);

create table app.idempotency_keys (
  user_id uuid not null references app.users(id) on delete cascade,
  scope text not null,
  key text not null check (char_length(key) between 16 and 100),
  result_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, scope, key)
);

-- ── Bookings ───────────────────────────────────────────────────────────
create table app.bookings (
  id uuid primary key default gen_random_uuid(),
  public_ref text not null unique,
  university_id uuid not null,
  business_id uuid not null,
  listing_id uuid not null references app.listings(id),
  buyer_id uuid not null references app.users(id),
  status app.booking_status not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  during tstzrange not null,
  price_sen bigint not null check (price_sen >= 0),
  buyer_note text check (char_length(buyer_note) <= 500),
  commission_policy_id uuid references app.commission_policies(id),
  commission_rate_bps int check (commission_rate_bps between 0 and 5000),
  reschedule_count int not null default 0,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (business_id, university_id) references app.seller_businesses(id, university_id),
  check (ends_at > starts_at),
  check (lower(during) = starts_at and upper(during) >= ends_at),
  constraint bookings_no_overlap exclude using gist (business_id with =, during with &&)
    where (status in ('pending_approval','confirmed'))
);
create index bookings_buyer_idx on app.bookings (buyer_id, starts_at desc);
create index bookings_business_idx on app.bookings (business_id, starts_at);

create table app.booking_events (
  id bigint generated always as identity primary key,
  booking_id uuid not null references app.bookings(id) on delete cascade,
  from_status app.booking_status,
  to_status app.booking_status not null,
  old_starts_at timestamptz,
  new_starts_at timestamptz,
  actor_id uuid references app.users(id),
  actor_role text not null check (actor_role in ('buyer','seller','system','admin')),
  reason text,
  created_at timestamptz not null default now()
);

-- ── Payments ───────────────────────────────────────────────────────────
create table app.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid unique references app.orders(id) on delete cascade,
  booking_id uuid unique references app.bookings(id) on delete cascade,
  university_id uuid not null references app.universities(id),
  business_id uuid not null references app.seller_businesses(id),
  buyer_id uuid not null references app.users(id),
  method app.payment_method not null,
  status app.payment_status not null default 'pending',
  amount_sen bigint not null check (amount_sen >= 0),
  refunded_sen bigint not null default 0,
  provider text not null default 'manual',
  receipt_no text unique,
  confirmed_by uuid references app.users(id),
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(order_id, booking_id) = 1),
  check (refunded_sen between 0 and amount_sen),
  check (status not in ('confirmed','refunded') or (confirmed_by is not null and confirmed_at is not null)),
  check (status <> 'refunded' or refunded_sen = amount_sen)
);
create index payments_business_idx on app.payments (business_id, status, created_at desc);

create table app.payment_evidence (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references app.payments(id) on delete cascade,
  submitted_by uuid not null references app.users(id),
  reference_text text check (char_length(reference_text) <= 140),
  media_id uuid references app.media_assets(id) on delete set null,
  created_at timestamptz not null default now(),
  check (reference_text is not null or media_id is not null)
);

create table app.payment_events (
  id bigint generated always as identity primary key,
  payment_id uuid not null references app.payments(id) on delete cascade,
  from_status app.payment_status,
  to_status app.payment_status not null,
  amount_sen bigint,
  actor_id uuid references app.users(id),
  note text,
  created_at timestamptz not null default now()
);

create table app.refund_requests (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references app.payments(id) on delete cascade,
  requested_by uuid not null references app.users(id),
  amount_sen bigint not null check (amount_sen > 0),
  reason text not null check (char_length(reason) between 5 and 1000),
  status app.refund_request_status not null default 'requested',
  decided_by uuid references app.users(id),
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now()
);

create table app.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references app.payments(id),
  refund_request_id uuid unique references app.refund_requests(id),
  amount_sen bigint not null check (amount_sen > 0),
  reason text not null,
  recorded_by uuid not null references app.users(id),
  created_at timestamptz not null default now()
);

-- ── Commission & settlement ────────────────────────────────────────────
create table app.commission_records (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references app.universities(id),
  business_id uuid not null references app.seller_businesses(id),
  order_id uuid unique references app.orders(id),
  booking_id uuid unique references app.bookings(id),
  policy_id uuid not null references app.commission_policies(id),
  gross_sen bigint not null check (gross_sen >= 0),
  discount_sen bigint not null default 0 check (discount_sen >= 0),
  refunded_sen bigint not null default 0 check (refunded_sen >= 0),
  eligible_sen bigint not null check (eligible_sen >= 0),
  rate_bps int not null check (rate_bps between 0 and 5000),
  commission_sen bigint not null check (commission_sen >= 0),
  seller_net_sen bigint not null,
  is_synthetic_policy boolean not null default false,
  created_at timestamptz not null default now(),
  check (num_nonnulls(order_id, booking_id) = 1),
  check (eligible_sen = gross_sen - discount_sen - refunded_sen),
  check (seller_net_sen = eligible_sen - commission_sen)
);

create table app.commission_adjustments (
  id uuid primary key default gen_random_uuid(),
  commission_record_id uuid not null references app.commission_records(id),
  amount_sen bigint not null check (amount_sen <> 0),
  reason text not null,
  refund_id uuid unique references app.refunds(id),
  created_by uuid references app.users(id),
  created_at timestamptz not null default now()
);

create table app.settlements (
  id uuid primary key default gen_random_uuid(),
  public_ref text not null unique,
  business_id uuid not null references app.seller_businesses(id),
  university_id uuid not null references app.universities(id),
  amount_sen bigint not null check (amount_sen > 0),
  reference_text text not null check (char_length(reference_text) between 3 and 140),
  evidence_media_id uuid references app.media_assets(id) on delete set null,
  status app.settlement_status not null default 'submitted',
  submitted_by uuid not null references app.users(id),
  reviewed_by uuid references app.users(id),
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now()
);

create table app.settlement_allocations (
  settlement_id uuid not null references app.settlements(id) on delete cascade,
  commission_record_id uuid not null references app.commission_records(id),
  amount_sen bigint not null check (amount_sen > 0),
  primary key (settlement_id, commission_record_id)
);

-- Outstanding commission per business: records + adjustments − confirmed allocations.
create view app.business_commission_balance as
select b.id as business_id,
       coalesce(c.total, 0)::bigint as commission_sen,
       coalesce(a.total, 0)::bigint as adjustments_sen,
       coalesce(s.total, 0)::bigint as settled_sen,
       (coalesce(c.total, 0) + coalesce(a.total, 0) - coalesce(s.total, 0))::bigint as outstanding_sen
from app.seller_businesses b
left join (select business_id, sum(commission_sen) total from app.commission_records group by 1) c on c.business_id = b.id
left join (select r.business_id, sum(x.amount_sen) total from app.commission_adjustments x
           join app.commission_records r on r.id = x.commission_record_id group by 1) a on a.business_id = b.id
left join (select st.business_id, sum(al.amount_sen) total from app.settlement_allocations al
           join app.settlements st on st.id = al.settlement_id where st.status = 'confirmed' group by 1) s on s.business_id = b.id;

-- ── Messaging ──────────────────────────────────────────────────────────
create table app.conversations (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references app.universities(id),
  business_id uuid not null references app.seller_businesses(id) on delete cascade,
  buyer_id uuid not null references app.users(id),
  order_id uuid references app.orders(id) on delete set null,
  booking_id uuid references app.bookings(id) on delete set null,
  service_request_id uuid references app.service_requests(id) on delete set null,
  listing_id uuid references app.listings(id) on delete set null,
  last_message_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index conversations_general_uq on app.conversations (business_id, buyer_id)
  where order_id is null and booking_id is null and service_request_id is null;
create unique index conversations_order_uq on app.conversations (order_id) where order_id is not null;
create unique index conversations_booking_uq on app.conversations (booking_id) where booking_id is not null;
create unique index conversations_request_uq on app.conversations (service_request_id) where service_request_id is not null;

create table app.conversation_members (
  conversation_id uuid not null references app.conversations(id) on delete cascade,
  user_id uuid not null references app.users(id) on delete cascade,
  side text not null check (side in ('buyer','seller')),
  last_read_at timestamptz,
  primary key (conversation_id, user_id)
);
create index conversation_members_user_idx on app.conversation_members (user_id);

create table app.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references app.conversations(id) on delete cascade,
  sender_id uuid not null references app.users(id),
  body text check (char_length(body) <= 4000),
  attachment_media_id uuid references app.media_assets(id) on delete set null,
  is_hidden boolean not null default false,
  created_at timestamptz not null default now(),
  check (body is not null or attachment_media_id is not null)
);
create index messages_conv_idx on app.messages (conversation_id, created_at);

create table app.blocks (
  blocker_id uuid not null references app.users(id) on delete cascade,
  blocked_id uuid not null references app.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

-- ── Reviews, favourites ───────────────────────────────────────────────
create table app.reviews (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references app.universities(id),
  business_id uuid not null references app.seller_businesses(id) on delete cascade,
  listing_id uuid references app.listings(id) on delete set null,
  author_id uuid not null references app.users(id),
  order_id uuid unique references app.orders(id),
  booking_id uuid unique references app.bookings(id),
  rating smallint not null check (rating between 1 and 5),
  body text check (char_length(body) <= 2000),
  seller_reply text check (char_length(seller_reply) <= 1000),
  seller_replied_at timestamptz,
  is_hidden boolean not null default false,
  hidden_reason text,
  is_synthetic boolean not null default false,
  created_at timestamptz not null default now(),
  check (num_nonnulls(order_id, booking_id) = 1)
);
create index reviews_business_idx on app.reviews (business_id, created_at desc);

create table app.favourites (
  user_id uuid not null references app.users(id) on delete cascade,
  listing_id uuid not null references app.listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);

create table app.saved_businesses (
  user_id uuid not null references app.users(id) on delete cascade,
  business_id uuid not null references app.seller_businesses(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, business_id)
);

create table app.recently_viewed (
  user_id uuid not null references app.users(id) on delete cascade,
  listing_id uuid not null references app.listings(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);

-- ── Notifications ──────────────────────────────────────────────────────
create table app.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.users(id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  link_path text check (link_path is null or link_path ~ '^/'),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on app.notifications (user_id, created_at desc);

create table app.notification_preferences (
  user_id uuid not null references app.users(id) on delete cascade,
  type text not null,
  in_app boolean not null default true,
  email boolean not null default true,
  primary key (user_id, type)
);

-- ── Trust & safety ─────────────────────────────────────────────────────
create table app.reports (
  id uuid primary key default gen_random_uuid(),
  university_id uuid references app.universities(id),
  reporter_id uuid not null references app.users(id),
  target_type text not null check (target_type in ('listing','business','review','message','user')),
  target_id uuid not null,
  reason text not null check (reason in ('prohibited_item','scam_or_fraud','harassment','misleading','offensive','safety','other')),
  note text check (char_length(note) <= 1000),
  status app.report_status not null default 'open',
  handled_by uuid references app.users(id),
  handled_at timestamptz,
  resolution_note text,
  created_at timestamptz not null default now()
);
create index reports_queue_idx on app.reports (university_id, status, created_at);

create table app.disputes (
  id uuid primary key default gen_random_uuid(),
  public_ref text not null unique,
  university_id uuid not null references app.universities(id),
  opened_by uuid not null references app.users(id),
  order_id uuid references app.orders(id),
  booking_id uuid references app.bookings(id),
  payment_id uuid references app.payments(id),
  reason text not null check (char_length(reason) between 10 and 2000),
  status app.dispute_status not null default 'open',
  resolution_note text,
  resolved_by uuid references app.users(id),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  check (num_nonnulls(order_id, booking_id) = 1)
);

create table app.support_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references app.users(id) on delete set null,
  email citext not null,
  name text not null check (char_length(name) between 1 and 100),
  topic text not null check (topic in ('account','order','booking','payment','seller','safety','press','other')),
  body text not null check (char_length(body) between 10 and 4000),
  status text not null default 'open' check (status in ('open','answered','closed')),
  created_at timestamptz not null default now()
);

-- ── Content ────────────────────────────────────────────────────────────
create table app.founder_profiles (
  id uuid primary key default gen_random_uuid(),
  slot smallint not null unique check (slot between 1 and 12),
  full_name text,
  position text,
  biography text,
  contribution text,
  linkedin_url text check (linkedin_url is null or linkedin_url ~ '^https://([a-z]{2,3}\.)?linkedin\.com/'),
  portrait_path text not null,
  alt_text text,
  publication_consent boolean not null default false,
  is_published boolean not null default false,
  updated_by uuid references app.users(id),
  updated_at timestamptz not null default now(),
  check (not is_published or (full_name is not null and position is not null and biography is not null and publication_consent))
);

create table app.hackathon_entries (
  id uuid primary key default gen_random_uuid(),
  hackathon_name text,
  event_date date,
  team_info text,
  motivation text,
  journey text,
  achievement text,
  award text,
  award_verified boolean not null default false,
  verification_source_url text,
  certificate_media_id uuid references app.media_assets(id) on delete set null,
  photo_media_id uuid references app.media_assets(id) on delete set null,
  is_published boolean not null default false,
  sort_order int not null default 0,
  updated_at timestamptz not null default now(),
  check (award is null or not is_published or (award_verified and verification_source_url is not null))
);

-- ── Audit & rate limiting ──────────────────────────────────────────────
create table app.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity_type text not null,
  entity_id text,
  university_id uuid,
  details jsonb,
  created_at timestamptz not null default now()
);
create index audit_entity_idx on app.audit_logs (entity_type, entity_id, created_at desc);
create index audit_time_idx on app.audit_logs (created_at desc);

create table app.rate_limits (
  key text not null,
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (key, window_start)
);

-- Audit log is append-only.
create function app.forbid_change() returns trigger language plpgsql as $$
begin raise exception 'append-only table: %', tg_table_name using errcode = '42501'; end $$;
create trigger audit_logs_append_only before update or delete on app.audit_logs
  for each row execute function app.forbid_change();
create trigger order_events_append_only before update or delete on app.order_events
  for each row execute function app.forbid_change();
create trigger payment_events_append_only before update or delete on app.payment_events
  for each row execute function app.forbid_change();
create trigger commission_records_immutable before update or delete on app.commission_records
  for each row execute function app.forbid_change();
create trigger commission_adjustments_immutable before update or delete on app.commission_adjustments
  for each row execute function app.forbid_change();
create trigger refunds_immutable before update or delete on app.refunds
  for each row execute function app.forbid_change();
