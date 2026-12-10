import 'server-only';
import type { Db } from '@/lib/db';
import type { Actor } from './actor';
import { scopeFor } from './actor';

/** null = all universities; array = only these (possibly empty → nothing). */
export type Scope = string[] | null;
export function scopeOf(actor: Actor, permission: string): Scope {
  const s = scopeFor(actor, permission);
  return s === 'all' ? null : s;
}
export const PAGE = 25;
const off = (page: number) => (Math.max(page, 1) - 1) * PAGE;
const like = (s: string) => `%${s.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
function page<T>(rows: T[]) { return { rows: rows.slice(0, PAGE), hasMore: rows.length > PAGE }; }

export async function universitiesInScope(db: Db, scope: Scope) {
  return (await db.query(`select id, short_name, name from app.universities where ($1::uuid[] is null or id = any($1::uuid[])) order by name`, [scope])).rows;
}

export async function queueCounts(db: Db, actor: Actor) {
  const s = (p: string) => scopeOf(actor, p);
  const one = async (sql: string, sc: Scope) => (await db.query(sql, [sc])).rows[0].n as number;
  return {
    verifications: await one(`select count(*)::int n from app.verification_requests where status='pending' and method='document' and ($1::uuid[] is null or university_id = any($1::uuid[]))`, s('verification.review')),
    businesses: await one(`select count(*)::int n from app.seller_businesses where status='submitted' and ($1::uuid[] is null or university_id = any($1::uuid[]))`, s('business.review')),
    reports: await one(`select count(*)::int n from app.reports where status='open' and ($1::uuid[] is null or university_id = any($1::uuid[]) or (university_id is null and $1::uuid[] is null))`, s('report.handle')),
    disputes: await one(`select count(*)::int n from app.disputes where status='open' and ($1::uuid[] is null or university_id = any($1::uuid[]))`, s('dispute.resolve')),
    settlements: await one(`select count(*)::int n from app.settlements where status='submitted' and ($1::uuid[] is null or university_id = any($1::uuid[]))`, s('settlement.review')),
  };
}

// ── Verifications ──────────────────────────────────────────────────────
export async function listVerifications(db: Db, scope: Scope, f: { status?: string; q?: string; page: number }) {
  const r = await db.query(
    `select v.id, v.method, v.status, v.created_at, v.institutional_email, v.document_media_id, v.document_deleted_at, v.decision_reason, v.reviewed_at,
            u.email, p.display_name, un.short_name, un.id as university_id, rv.email as reviewer_email
       from app.verification_requests v join app.users u on u.id=v.user_id join app.profiles p on p.id=v.user_id
       join app.universities un on un.id=v.university_id left join app.users rv on rv.id=v.reviewed_by
      where ($1::uuid[] is null or v.university_id = any($1::uuid[]))
        and ($2::text is null or v.status::text = $2) and ($3::text is null or u.email ilike $3 or p.display_name ilike $3)
      order by (v.status='pending') desc, v.created_at desc limit ${PAGE + 1} offset ${off(f.page)}`,
    [scope, f.status || null, f.q ? like(f.q) : null]);
  return page(r.rows);
}

// ── Businesses ─────────────────────────────────────────────────────────
export async function listBusinesses(db: Db, scope: Scope, f: { status?: string; q?: string; page: number }) {
  const r = await db.query(
    `select b.id, b.name, b.slug, b.status, b.status_reason, b.verified_business, b.is_synthetic, b.created_at, un.short_name, un.slug as uni_slug,
            u.email as owner_email, (select count(*)::int from app.listings l where l.business_id=b.id and l.status <> 'removed') as listings
       from app.seller_businesses b join app.universities un on un.id=b.university_id join app.users u on u.id=b.owner_id
      where ($1::uuid[] is null or b.university_id = any($1::uuid[])) and ($2::text is null or b.status::text=$2)
        and ($3::text is null or b.name ilike $3 or u.email ilike $3)
      order by (b.status='submitted') desc, b.created_at desc limit ${PAGE + 1} offset ${off(f.page)}`,
    [scope, f.status || null, f.q ? like(f.q) : null]);
  return page(r.rows);
}

// ── Listings ───────────────────────────────────────────────────────────
export async function listListings(db: Db, scope: Scope, f: { status?: string; q?: string; page: number }) {
  const r = await db.query(
    `select l.id, l.title, l.slug, l.type, l.status, l.removed_reason, l.is_synthetic, l.created_at, b.name as business_name, b.slug as biz_slug,
            un.short_name, un.slug as uni_slug
       from app.listings l join app.seller_businesses b on b.id=l.business_id join app.universities un on un.id=l.university_id
      where ($1::uuid[] is null or l.university_id = any($1::uuid[])) and ($2::text is null or l.status::text=$2)
        and ($3::text is null or l.title ilike $3 or b.name ilike $3)
      order by l.created_at desc limit ${PAGE + 1} offset ${off(f.page)}`,
    [scope, f.status || null, f.q ? like(f.q) : null]);
  return page(r.rows);
}

// ── Reviews ────────────────────────────────────────────────────────────
export async function listReviews(db: Db, scope: Scope, f: { hidden?: string; q?: string; page: number }) {
  const r = await db.query(
    `select r.id, r.rating, r.body, r.is_hidden, r.hidden_reason, r.is_synthetic, r.created_at, p.display_name, b.name as business_name, un.short_name, l.title as listing_title
       from app.reviews r join app.profiles p on p.id=r.author_id join app.seller_businesses b on b.id=r.business_id
       join app.universities un on un.id=r.university_id left join app.listings l on l.id=r.listing_id
      where ($1::uuid[] is null or r.university_id = any($1::uuid[]))
        and ($2::text is null or ($2='hidden' and r.is_hidden) or ($2='visible' and not r.is_hidden))
        and ($3::text is null or r.body ilike $3 or b.name ilike $3)
      order by r.created_at desc limit ${PAGE + 1} offset ${off(f.page)}`,
    [scope, f.hidden || null, f.q ? like(f.q) : null]);
  return page(r.rows);
}

// ── Reports ────────────────────────────────────────────────────────────
export async function listReports(db: Db, scope: Scope, f: { status?: string; page: number }) {
  const r = await db.query(
    `select rp.*, u.email as reporter_email, un.short_name,
            case rp.target_type
              when 'listing' then (select l.title || ' — ' || b.name from app.listings l join app.seller_businesses b on b.id=l.business_id where l.id=rp.target_id)
              when 'business' then (select name from app.seller_businesses where id=rp.target_id)
              when 'review' then (select coalesce(left(body, 80), '(no text)') from app.reviews where id=rp.target_id)
              when 'message' then (select coalesce(left(body, 80), '(attachment)') from app.messages where id=rp.target_id)
              when 'user' then (select email from app.users where id=rp.target_id) end as target_summary,
            case rp.target_type
              when 'listing' then (select '/campus/' || un2.slug || '/' || b.slug || '/' || l.slug from app.listings l join app.seller_businesses b on b.id=l.business_id join app.universities un2 on un2.id=l.university_id where l.id=rp.target_id)
              when 'business' then (select '/campus/' || un2.slug || '/' || b.slug from app.seller_businesses b join app.universities un2 on un2.id=b.university_id where b.id=rp.target_id)
              when 'user' then '/admin/users/' || rp.target_id end as target_link
       from app.reports rp join app.users u on u.id=rp.reporter_id left join app.universities un on un.id=rp.university_id
      where ($1::uuid[] is null or rp.university_id = any($1::uuid[])) and ($2::text is null or rp.status::text=$2)
      order by (rp.status='open') desc, rp.created_at desc limit ${PAGE + 1} offset ${off(f.page)}`,
    [scope, f.status || null]);
  return page(r.rows);
}

// ── Disputes ───────────────────────────────────────────────────────────
export async function listDisputes(db: Db, scope: Scope, f: { status?: string; page: number }) {
  const r = await db.query(
    `select d.id, d.public_ref, d.status, d.reason, d.created_at, d.resolved_at, un.short_name, u.email as opened_by_email,
            o.public_ref as order_ref, k.public_ref as booking_ref, p.amount_sen, p.status as payment_status
       from app.disputes d join app.universities un on un.id=d.university_id join app.users u on u.id=d.opened_by
       left join app.orders o on o.id=d.order_id left join app.bookings k on k.id=d.booking_id left join app.payments p on p.id=d.payment_id
      where ($1::uuid[] is null or d.university_id = any($1::uuid[])) and ($2::text is null or d.status::text=$2)
      order by (d.status='open') desc, d.created_at desc limit ${PAGE + 1} offset ${off(f.page)}`,
    [scope, f.status || null]);
  return page(r.rows);
}

export async function disputeDetail(db: Db, scope: Scope, id: string) {
  const d = (await db.query(
    `select d.*, un.short_name, u.email as opened_by_email, rb.email as resolved_by_email
       from app.disputes d join app.universities un on un.id=d.university_id join app.users u on u.id=d.opened_by left join app.users rb on rb.id=d.resolved_by
      where d.id=$2 and ($1::uuid[] is null or d.university_id = any($1::uuid[]))`, [scope, id])).rows[0];
  if (!d) return null;
  const payment = d.payment_id ? await paymentDetailRaw(db, d.payment_id) : null;
  const events = d.order_id
    ? (await db.query(`select from_status, to_status, actor_role, reason, created_at from app.order_events where order_id=$1 order by id`, [d.order_id])).rows
    : (await db.query(`select from_status, to_status, actor_role, reason, created_at from app.booking_events where booking_id=$1 order by id`, [d.booking_id])).rows;
  const source = d.order_id
    ? (await db.query(`select id, public_ref, status, total_sen as amount_sen from app.orders where id=$1`, [d.order_id])).rows[0]
    : (await db.query(`select id, public_ref, status, price_sen as amount_sen from app.bookings where id=$1`, [d.booking_id])).rows[0];
  return { dispute: d, payment, events, source };
}

// ── Orders & bookings ──────────────────────────────────────────────────
export async function listOrders(db: Db, scope: Scope, f: { status?: string; uni?: string; from?: string; to?: string; q?: string; page: number }) {
  const r = await db.query(
    `select o.id, o.public_ref, o.status, o.total_sen, o.placed_at, o.fulfilment, un.short_name, b.name as business_name, u.email as buyer_email, p.status as payment_status, p.method
       from app.orders o join app.universities un on un.id=o.university_id join app.seller_businesses b on b.id=o.business_id
       join app.users u on u.id=o.buyer_id left join app.payments p on p.order_id=o.id
      where ($1::uuid[] is null or o.university_id = any($1::uuid[])) and ($2::text is null or o.status::text=$2)
        and ($3::uuid is null or o.university_id=$3) and ($4::date is null or (o.placed_at at time zone 'Asia/Kuala_Lumpur')::date >= $4)
        and ($5::date is null or (o.placed_at at time zone 'Asia/Kuala_Lumpur')::date <= $5) and ($6::text is null or o.public_ref ilike $6 or u.email ilike $6 or b.name ilike $6)
      order by o.placed_at desc limit ${PAGE + 1} offset ${off(f.page)}`,
    [scope, f.status || null, f.uni || null, f.from || null, f.to || null, f.q ? like(f.q) : null]);
  return page(r.rows);
}

export async function orderDetail(db: Db, scope: Scope, id: string) {
  const o = (await db.query(
    `select o.*, un.short_name, b.name as business_name, u.email as buyer_email, pp.label as pickup_label, d.location_text
       from app.orders o join app.universities un on un.id=o.university_id join app.seller_businesses b on b.id=o.business_id join app.users u on u.id=o.buyer_id
       left join app.business_pickup_points pp on pp.id=o.pickup_point_id left join app.order_deliveries d on d.order_id=o.id
      where o.id=$2 and ($1::uuid[] is null or o.university_id = any($1::uuid[]))`, [scope, id])).rows[0];
  if (!o) return null;
  const items = (await db.query(`select title_snapshot, variant_snapshot, unit_price_sen, quantity, line_total_sen from app.order_items where order_id=$1`, [id])).rows;
  const events = (await db.query(`select e.from_status, e.to_status, e.actor_role, e.reason, e.created_at, u.email from app.order_events e left join app.users u on u.id=e.actor_id where order_id=$1 order by e.id`, [id])).rows;
  const pid = (await db.query(`select id from app.payments where order_id=$1`, [id])).rows[0]?.id;
  return { order: o, items, events, payment: pid ? await paymentDetailRaw(db, pid) : null };
}

export async function listBookings(db: Db, scope: Scope, f: { status?: string; uni?: string; from?: string; to?: string; q?: string; page: number }) {
  const r = await db.query(
    `select k.id, k.public_ref, k.status, k.price_sen, k.starts_at, un.short_name, b.name as business_name, l.title, u.email as buyer_email, p.status as payment_status
       from app.bookings k join app.universities un on un.id=k.university_id join app.seller_businesses b on b.id=k.business_id
       join app.listings l on l.id=k.listing_id join app.users u on u.id=k.buyer_id left join app.payments p on p.booking_id=k.id
      where ($1::uuid[] is null or k.university_id = any($1::uuid[])) and ($2::text is null or k.status::text=$2)
        and ($3::uuid is null or k.university_id=$3) and ($4::date is null or (k.starts_at at time zone 'Asia/Kuala_Lumpur')::date >= $4)
        and ($5::date is null or (k.starts_at at time zone 'Asia/Kuala_Lumpur')::date <= $5) and ($6::text is null or k.public_ref ilike $6 or u.email ilike $6 or b.name ilike $6)
      order by k.starts_at desc limit ${PAGE + 1} offset ${off(f.page)}`,
    [scope, f.status || null, f.uni || null, f.from || null, f.to || null, f.q ? like(f.q) : null]);
  return page(r.rows);
}

export async function bookingDetail(db: Db, scope: Scope, id: string) {
  const k = (await db.query(
    `select k.*, un.short_name, b.name as business_name, l.title, u.email as buyer_email
       from app.bookings k join app.universities un on un.id=k.university_id join app.seller_businesses b on b.id=k.business_id
       join app.listings l on l.id=k.listing_id join app.users u on u.id=k.buyer_id
      where k.id=$2 and ($1::uuid[] is null or k.university_id = any($1::uuid[]))`, [scope, id])).rows[0];
  if (!k) return null;
  const events = (await db.query(`select e.from_status, e.to_status, e.actor_role, e.reason, e.old_starts_at, e.new_starts_at, e.created_at, u.email from app.booking_events e left join app.users u on u.id=e.actor_id where booking_id=$1 order by e.id`, [id])).rows;
  const pid = (await db.query(`select id from app.payments where booking_id=$1`, [id])).rows[0]?.id;
  return { booking: k, events, payment: pid ? await paymentDetailRaw(db, pid) : null };
}

// ── Payments ───────────────────────────────────────────────────────────
export async function listPayments(db: Db, scope: Scope, f: { status?: string; method?: string; q?: string; page: number }) {
  const r = await db.query(
    `select p.id, p.status, p.method, p.amount_sen, p.refunded_sen, p.receipt_no, p.created_at, p.confirmed_at, un.short_name, b.name as business_name,
            u.email as buyer_email, o.public_ref as order_ref, k.public_ref as booking_ref,
            (select count(*)::int from app.payment_evidence e where e.payment_id=p.id) as evidence_count
       from app.payments p join app.universities un on un.id=p.university_id join app.seller_businesses b on b.id=p.business_id join app.users u on u.id=p.buyer_id
       left join app.orders o on o.id=p.order_id left join app.bookings k on k.id=p.booking_id
      where ($1::uuid[] is null or p.university_id = any($1::uuid[])) and ($2::text is null or p.status::text=$2) and ($3::text is null or p.method::text=$3)
        and ($4::text is null or o.public_ref ilike $4 or k.public_ref ilike $4 or u.email ilike $4 or b.name ilike $4 or p.receipt_no ilike $4)
      order by p.created_at desc limit ${PAGE + 1} offset ${off(f.page)}`,
    [scope, f.status || null, f.method || null, f.q ? like(f.q) : null]);
  return page(r.rows);
}

async function paymentDetailRaw(db: Db, id: string) {
  const p = (await db.query(
    `select p.*, un.short_name, b.name as business_name, u.email as buyer_email, cb.email as confirmed_by_email, o.public_ref as order_ref, k.public_ref as booking_ref
       from app.payments p join app.universities un on un.id=p.university_id join app.seller_businesses b on b.id=p.business_id join app.users u on u.id=p.buyer_id
       left join app.users cb on cb.id=p.confirmed_by left join app.orders o on o.id=p.order_id left join app.bookings k on k.id=p.booking_id where p.id=$1`, [id])).rows[0];
  if (!p) return null;
  const evidence = (await db.query(`select e.reference_text, e.media_id, e.created_at, u.email from app.payment_evidence e join app.users u on u.id=e.submitted_by where payment_id=$1 order by e.created_at`, [id])).rows;
  const events = (await db.query(`select e.from_status, e.to_status, e.amount_sen, e.note, e.created_at, u.email from app.payment_events e left join app.users u on u.id=e.actor_id where payment_id=$1 order by e.id`, [id])).rows;
  const refunds = (await db.query(`select r.amount_sen, r.reason, r.created_at, u.email from app.refunds r join app.users u on u.id=r.recorded_by where payment_id=$1 order by r.created_at`, [id])).rows;
  const refundRequests = (await db.query(`select amount_sen, reason, status, decision_note, created_at from app.refund_requests where payment_id=$1 order by created_at`, [id])).rows;
  return { payment: p, evidence, events, refunds, refundRequests };
}

export async function paymentDetail(db: Db, scope: Scope, id: string) {
  const ok = (await db.query(`select 1 from app.payments where id=$2 and ($1::uuid[] is null or university_id = any($1::uuid[]))`, [scope, id])).rowCount;
  return ok ? paymentDetailRaw(db, id) : null;
}

// ── Commission ─────────────────────────────────────────────────────────
export async function listPolicies(db: Db) {
  return (await db.query(
    `select cp.*, (cp.effective_from <= now() and (cp.effective_to is null or cp.effective_to > now())) as in_force, un.short_name, c.name as category_name, u.email as created_by_email
       from app.commission_policies cp left join app.universities un on un.id=cp.university_id left join app.categories c on c.id=cp.category_id
       left join app.users u on u.id=cp.created_by order by cp.effective_from desc`)).rows;
}

export async function listCommissionRecords(db: Db, scope: Scope, f: { q?: string; synthetic?: string; page: number }) {
  const r = await db.query(
    `select cr.id, cr.created_at, cr.gross_sen, cr.discount_sen, cr.refunded_sen, cr.eligible_sen, cr.rate_bps, cr.commission_sen, cr.seller_net_sen, cr.is_synthetic_policy,
            coalesce((select sum(amount_sen) from app.commission_adjustments a where a.commission_record_id=cr.id),0)::bigint as adjustments_sen,
            b.name as business_name, un.short_name, o.public_ref as order_ref, k.public_ref as booking_ref
       from app.commission_records cr join app.seller_businesses b on b.id=cr.business_id join app.universities un on un.id=cr.university_id
       left join app.orders o on o.id=cr.order_id left join app.bookings k on k.id=cr.booking_id
      where ($1::uuid[] is null or cr.university_id = any($1::uuid[])) and ($2::text is null or b.name ilike $2 or o.public_ref ilike $2 or k.public_ref ilike $2)
        and ($3::text is null or ($3='synthetic' and cr.is_synthetic_policy) or ($3='commercial' and not cr.is_synthetic_policy))
      order by cr.created_at desc limit ${PAGE + 1} offset ${off(f.page)}`,
    [scope, f.q ? like(f.q) : null, f.synthetic || null]);
  return page(r.rows);
}

export async function listSettlements(db: Db, scope: Scope, f: { status?: string; page: number }) {
  const r = await db.query(
    `select s.*, b.name as business_name, un.short_name, u.email as submitted_by_email, rv.email as reviewed_by_email,
            (select outstanding_sen from app.business_commission_balance v where v.business_id=s.business_id) as outstanding_sen
       from app.settlements s join app.seller_businesses b on b.id=s.business_id join app.universities un on un.id=s.university_id
       join app.users u on u.id=s.submitted_by left join app.users rv on rv.id=s.reviewed_by
      where ($1::uuid[] is null or s.university_id = any($1::uuid[])) and ($2::text is null or s.status::text=$2)
      order by (s.status='submitted') desc, s.created_at desc limit ${PAGE + 1} offset ${off(f.page)}`,
    [scope, f.status || null]);
  return page(r.rows);
}

// ── Users ──────────────────────────────────────────────────────────────
export async function listUsers(db: Db, f: { q?: string; suspended?: string; page: number }) {
  const r = await db.query(
    `select u.id, u.email, u.email_verified_at, u.is_suspended, u.created_at, u.last_login_at, p.display_name, p.is_synthetic,
            (select string_agg(un.short_name || ':' || m.status, ', ') from app.university_memberships m join app.universities un on un.id=m.university_id where m.user_id=u.id) as memberships,
            (select string_agg(role_code, ', ') from app.user_roles where user_id=u.id) as roles
       from app.users u join app.profiles p on p.id=u.id
      where ($1::text is null or u.email ilike $1 or p.display_name ilike $1) and ($2::text is null or ($2='yes' and u.is_suspended) or ($2='no' and not u.is_suspended))
      order by u.created_at desc limit ${PAGE + 1} offset ${off(f.page)}`,
    [f.q ? like(f.q) : null, f.suspended || null]);
  return page(r.rows);
}

export async function userDetail(db: Db, id: string) {
  const u = (await db.query(`select u.id, u.email, u.email_verified_at, u.is_suspended, u.suspended_reason, u.created_at, u.last_login_at, p.display_name, p.is_synthetic
                               from app.users u join app.profiles p on p.id=u.id where u.id=$1`, [id])).rows[0];
  if (!u) return null;
  const memberships = (await db.query(`select m.status, m.method, m.approved_at, un.short_name, un.name from app.university_memberships m join app.universities un on un.id=m.university_id where m.user_id=$1`, [id])).rows;
  const roles = (await db.query(`select r.id, r.role_code, r.granted_at, un.short_name from app.user_roles r left join app.universities un on un.id=r.university_id where r.user_id=$1`, [id])).rows;
  const businesses = (await db.query(`select b.id, b.name, b.status, bm.role, un.short_name from app.business_members bm join app.seller_businesses b on b.id=bm.business_id join app.universities un on un.id=b.university_id where bm.user_id=$1`, [id])).rows;
  const sessions = (await db.query(`select count(*)::int n from app.sessions where user_id=$1 and revoked_at is null and expires_at > now()`, [id])).rows[0].n;
  return { user: u, memberships, roles, businesses, sessions };
}

// ── Universities, categories, content, settings ───────────────────────
export async function listUniversities(db: Db, scope: Scope) {
  return (await db.query(
    `select u.*, (select count(*)::int from app.campuses c where c.university_id=u.id) as campuses,
            (select count(*)::int from app.university_email_domains d where d.university_id=u.id) as domains,
            (select count(*)::int from app.university_memberships m where m.university_id=u.id and m.status='approved') as verified
       from app.universities u where ($1::uuid[] is null or u.id = any($1::uuid[])) order by u.name`, [scope])).rows;
}

export async function universityDetail(db: Db, scope: Scope, id: string) {
  const u = (await db.query(`select * from app.universities where id=$2 and ($1::uuid[] is null or id = any($1::uuid[]))`, [scope, id])).rows[0];
  if (!u) return null;
  const domains = (await db.query(`select domain from app.university_email_domains where university_id=$1 order by domain`, [id])).rows;
  const campuses = (await db.query(`select id, name, city, is_active from app.campuses where university_id=$1 order by name`, [id])).rows;
  const moderators = (await db.query(`select r.id, u.email from app.user_roles r join app.users u on u.id=r.user_id where r.role_code='campus_moderator' and r.university_id=$1`, [id])).rows;
  return { university: u, domains, campuses, moderators };
}

export async function listCategories(db: Db) {
  return (await db.query(`select c.*, (select count(*)::int from app.listings l where l.category_id=c.id) as listings from app.categories c order by sort_order, name`)).rows;
}

export async function contentData(db: Db) {
  const founders = (await db.query(`select * from app.founder_profiles order by slot`)).rows;
  const hackathon = (await db.query(`select * from app.hackathon_entries order by sort_order, event_date nulls last`)).rows;
  return { founders, hackathon };
}

export async function settingsData(db: Db) {
  return Object.fromEntries((await db.query(`select key, value from app.app_settings`)).rows.map((r) => [r.key, r.value]));
}

// ── Audit ──────────────────────────────────────────────────────────────
export async function listAudit(db: Db, scope: Scope, f: { action?: string; entity?: string; actor?: string; from?: string; to?: string; page: number }) {
  const r = await db.query(
    `select a.id, a.action, a.entity_type, a.entity_id, a.details, a.created_at, u.email as actor_email, un.short_name
       from app.audit_logs a left join app.users u on u.id=a.actor_id left join app.universities un on un.id=a.university_id
      where ($1::uuid[] is null or a.university_id = any($1::uuid[]))
        and ($2::text is null or a.action like $2) and ($3::text is null or a.entity_type=$3) and ($4::text is null or u.email ilike $4)
        and ($5::date is null or (a.created_at at time zone 'Asia/Kuala_Lumpur')::date >= $5) and ($6::date is null or (a.created_at at time zone 'Asia/Kuala_Lumpur')::date <= $6)
      order by a.id desc limit ${PAGE + 1} offset ${off(f.page)}`,
    [scope, f.action ? `${f.action.replace(/[%_\\]/g, '')}%` : null, f.entity || null, f.actor ? like(f.actor) : null, f.from || null, f.to || null]);
  return page(r.rows);
}

// ── Exports (no pagination, capped) ────────────────────────────────────
export async function exportRows(db: Db, kind: 'payments' | 'commission' | 'audit', scope: Scope) {
  if (kind === 'payments') return (await db.query(
    `select p.created_at, un.short_name as university, b.name as business, coalesce(o.public_ref, k.public_ref) as reference, p.method, p.status,
            p.amount_sen, p.refunded_sen, p.receipt_no, p.confirmed_at
       from app.payments p join app.universities un on un.id=p.university_id join app.seller_businesses b on b.id=p.business_id
       left join app.orders o on o.id=p.order_id left join app.bookings k on k.id=p.booking_id
      where ($1::uuid[] is null or p.university_id = any($1::uuid[])) order by p.created_at desc limit 20000`, [scope])).rows;
  if (kind === 'commission') return (await db.query(
    `select cr.created_at, un.short_name as university, b.name as business, coalesce(o.public_ref, k.public_ref) as reference, cr.gross_sen, cr.discount_sen,
            cr.refunded_sen, cr.eligible_sen, cr.rate_bps, cr.commission_sen,
            coalesce((select sum(amount_sen) from app.commission_adjustments a where a.commission_record_id=cr.id),0)::bigint as adjustments_sen,
            cr.seller_net_sen, cr.is_synthetic_policy
       from app.commission_records cr join app.seller_businesses b on b.id=cr.business_id join app.universities un on un.id=cr.university_id
       left join app.orders o on o.id=cr.order_id left join app.bookings k on k.id=cr.booking_id
      where ($1::uuid[] is null or cr.university_id = any($1::uuid[])) order by cr.created_at desc limit 20000`, [scope])).rows;
  return (await db.query(
    `select a.created_at, u.email as actor, a.action, a.entity_type, a.entity_id, un.short_name as university, a.details::text as details
       from app.audit_logs a left join app.users u on u.id=a.actor_id left join app.universities un on un.id=a.university_id
      where ($1::uuid[] is null or a.university_id = any($1::uuid[])) order by a.id desc limit 20000`, [scope])).rows;
}
