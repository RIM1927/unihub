-- Row-level security: a second, independent layer behind the server's permission checks.
-- The application connects as role unihub_app (no BYPASSRLS, not table owner) and, inside each
-- request transaction, sets app.user_id (and app.context='system' for scheduled jobs).
-- This protects against query bugs (a missing WHERE clause), not against compromised server code.

create or replace function app.current_user_id() returns uuid
language sql stable as $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;

create or replace function app.is_system() returns boolean
language sql stable as $$ select coalesce(current_setting('app.context', true), '') = 'system' $$;

create or replace function app.is_admin() returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.user_roles where user_id = app.current_user_id() and role_code = 'platform_admin');
$$;

create or replace function app.is_moderator(u uuid) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.user_roles
                 where user_id = app.current_user_id() and role_code = 'campus_moderator' and university_id = u);
$$;

create or replace function app.is_business_member(b uuid) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.business_members where business_id = b and user_id = app.current_user_id());
$$;

create or replace function app.is_conversation_member(c uuid) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.conversation_members where conversation_id = c and user_id = app.current_user_id());
$$;

-- privileged = system job, platform admin, or moderator of the university
create or replace function app.is_staff_for(u uuid) returns boolean
language sql stable as $$ select app.is_system() or app.is_admin() or app.is_moderator(u) $$;

-- Orders & related
alter table app.orders enable row level security;
create policy orders_access on app.orders for all
  using (buyer_id = app.current_user_id() or app.is_business_member(business_id) or app.is_staff_for(university_id))
  with check (buyer_id = app.current_user_id() or app.is_business_member(business_id) or app.is_staff_for(university_id));

alter table app.order_items enable row level security;
create policy order_items_access on app.order_items for all
  using (exists (select 1 from app.orders o where o.id = order_id))
  with check (exists (select 1 from app.orders o where o.id = order_id));

alter table app.order_events enable row level security;
create policy order_events_access on app.order_events for all
  using (exists (select 1 from app.orders o where o.id = order_id))
  with check (exists (select 1 from app.orders o where o.id = order_id));

alter table app.order_deliveries enable row level security;
create policy order_deliveries_access on app.order_deliveries for all
  using (exists (select 1 from app.orders o where o.id = order_id))
  with check (exists (select 1 from app.orders o where o.id = order_id));

-- Bookings
alter table app.bookings enable row level security;
create policy bookings_access on app.bookings for all
  using (buyer_id = app.current_user_id() or app.is_business_member(business_id) or app.is_staff_for(university_id))
  with check (buyer_id = app.current_user_id() or app.is_business_member(business_id) or app.is_staff_for(university_id));

alter table app.booking_events enable row level security;
create policy booking_events_access on app.booking_events for all
  using (exists (select 1 from app.bookings b where b.id = booking_id))
  with check (exists (select 1 from app.bookings b where b.id = booking_id));

-- Service requests
alter table app.service_requests enable row level security;
create policy service_requests_access on app.service_requests for all
  using (buyer_id = app.current_user_id() or app.is_business_member(business_id) or app.is_staff_for(university_id))
  with check (buyer_id = app.current_user_id() or app.is_business_member(business_id) or app.is_staff_for(university_id));

-- Payments
alter table app.payments enable row level security;
create policy payments_access on app.payments for all
  using (buyer_id = app.current_user_id() or app.is_business_member(business_id) or app.is_staff_for(university_id))
  with check (buyer_id = app.current_user_id() or app.is_business_member(business_id) or app.is_staff_for(university_id));

alter table app.payment_evidence enable row level security;
create policy payment_evidence_access on app.payment_evidence for all
  using (exists (select 1 from app.payments p where p.id = payment_id))
  with check (exists (select 1 from app.payments p where p.id = payment_id));

alter table app.payment_events enable row level security;
create policy payment_events_access on app.payment_events for all
  using (exists (select 1 from app.payments p where p.id = payment_id))
  with check (exists (select 1 from app.payments p where p.id = payment_id));

alter table app.refund_requests enable row level security;
create policy refund_requests_access on app.refund_requests for all
  using (exists (select 1 from app.payments p where p.id = payment_id))
  with check (exists (select 1 from app.payments p where p.id = payment_id));

-- Commission & settlements: business members read; writes by system/admin context or business members (settlement submission)
alter table app.commission_records enable row level security;
create policy commission_records_access on app.commission_records for all
  using (app.is_business_member(business_id) or app.is_staff_for(university_id))
  with check (app.is_business_member(business_id) or app.is_staff_for(university_id));

alter table app.settlements enable row level security;
create policy settlements_access on app.settlements for all
  using (app.is_business_member(business_id) or app.is_staff_for(university_id))
  with check (app.is_business_member(business_id) or app.is_staff_for(university_id));

-- Messaging
alter table app.conversations enable row level security;
create policy conversations_access on app.conversations for all
  using (app.is_conversation_member(id) or buyer_id = app.current_user_id() or app.is_business_member(business_id) or app.is_staff_for(university_id))
  with check (buyer_id = app.current_user_id() or app.is_business_member(business_id) or app.is_staff_for(university_id));

alter table app.conversation_members enable row level security;
create policy conversation_members_access on app.conversation_members for all
  using (user_id = app.current_user_id() or app.is_conversation_member(conversation_id) or app.is_system() or app.is_admin())
  with check (app.is_system() or app.is_admin() or exists (select 1 from app.conversations c where c.id = conversation_id));

alter table app.messages enable row level security;
create policy messages_access on app.messages for all
  using (app.is_conversation_member(conversation_id) or app.is_admin() or app.is_system()
         or exists (select 1 from app.conversations c where c.id = conversation_id and app.is_moderator(c.university_id)))
  with check ((sender_id = app.current_user_id() and app.is_conversation_member(conversation_id)) or app.is_system() or app.is_admin());

-- Personal data
alter table app.notifications enable row level security;
create policy notifications_access on app.notifications for all
  using (user_id = app.current_user_id() or app.is_system() or app.is_admin())
  with check (true);  -- any authenticated flow may notify another user; reading is restricted

alter table app.verification_requests enable row level security;
create policy verification_access on app.verification_requests for all
  using (user_id = app.current_user_id() or app.is_staff_for(university_id))
  with check (user_id = app.current_user_id() or app.is_staff_for(university_id));

alter table app.carts enable row level security;
create policy carts_access on app.carts for all
  using (user_id = app.current_user_id() or app.is_system())
  with check (user_id = app.current_user_id() or app.is_system());

alter table app.cart_items enable row level security;
create policy cart_items_access on app.cart_items for all
  using (exists (select 1 from app.carts c where c.id = cart_id))
  with check (exists (select 1 from app.carts c where c.id = cart_id));

-- Grants for the application role (created by scripts/migrate.mjs).
grant usage on schema app to unihub_app;
grant select, insert, update, delete on all tables in schema app to unihub_app;
grant usage, select on all sequences in schema app to unihub_app;
grant execute on all functions in schema app to unihub_app;
revoke update, delete on app.audit_logs from unihub_app;
revoke update, delete on app.commission_records, app.commission_adjustments, app.refunds from unihub_app;
