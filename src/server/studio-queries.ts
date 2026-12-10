import 'server-only';
import type { Db } from '@/lib/db';
import type { Actor } from './actor';
import { forbidden, notFound } from '@/lib/errors';

/** Pick the business the seller is working on: explicit id → cookie → first membership. */
export function pickBusiness(actor: Actor, wanted?: string | null) {
  if (!actor.businesses.length) return null;
  return actor.businesses.find((b) => b.id === wanted) ?? actor.businesses[0];
}

export async function businessRow(db: Db, actor: Actor, businessId: string) {
  if (!actor.businesses.some((b) => b.id === businessId)) throw forbidden();
  const r = await db.query(
    `select b.*, u.slug as university_slug, u.name as university_name, u.short_name
       from app.seller_businesses b join app.universities u on u.id = b.university_id where b.id=$1`, [businessId]);
  if (!r.rowCount) throw notFound();
  return r.rows[0];
}

export async function needsAttention(db: Db, businessId: string) {
  const [orders, bookingsPending, today, payments, requests, refunds] = await Promise.all([
    db.query(`select id, public_ref, total_sen, placed_at, accept_by from app.orders where business_id=$1 and status='pending_acceptance' order by accept_by limit 20`, [businessId]),
    db.query(`select b.id, b.public_ref, b.starts_at, l.title from app.bookings b join app.listings l on l.id=b.listing_id where b.business_id=$1 and b.status='pending_approval' order by starts_at limit 20`, [businessId]),
    db.query(`select b.id, b.public_ref, b.starts_at, l.title, p.display_name from app.bookings b join app.listings l on l.id=b.listing_id join app.profiles p on p.id=b.buyer_id
               where b.business_id=$1 and b.status='confirmed' and (b.starts_at at time zone 'Asia/Kuala_Lumpur')::date = (now() at time zone 'Asia/Kuala_Lumpur')::date order by starts_at`, [businessId]),
    db.query(`select p.id, p.order_id, p.booking_id, p.amount_sen, p.method, coalesce(o.public_ref, k.public_ref) as ref,
                     (select count(*)::int from app.payment_evidence e where e.payment_id=p.id) as evidence
                from app.payments p left join app.orders o on o.id=p.order_id left join app.bookings k on k.id=p.booking_id
               where p.business_id=$1 and p.status='pending' and coalesce(o.status::text, k.status::text) not in ('cancelled','rejected','expired','declined','cancelled_by_buyer','cancelled_by_seller')
               order by p.created_at limit 20`, [businessId]),
    db.query(`select sr.id, sr.public_ref, sr.created_at, l.title from app.service_requests sr join app.listings l on l.id=sr.listing_id where sr.business_id=$1 and sr.status='open' order by sr.created_at limit 20`, [businessId]),
    db.query(`select rr.id, rr.amount_sen, rr.reason, p.order_id, p.booking_id from app.refund_requests rr join app.payments p on p.id=rr.payment_id where p.business_id=$1 and rr.status='requested' order by rr.created_at`, [businessId]),
  ]);
  return { orders: orders.rows, bookingsPending: bookingsPending.rows, today: today.rows, payments: payments.rows, requests: requests.rows, refunds: refunds.rows };
}

export async function listingsOf(db: Db, businessId: string) {
  return (await db.query(
    `select l.id, l.slug, l.title, l.type, l.status, l.base_price_sen, l.price_note, l.removed_reason, l.rating_count, c.name as category_name,
            (select coalesce(sum(i.on_hand),0)::int from app.product_variants v join app.inventory i on i.variant_id=v.id where v.listing_id=l.id and v.is_active) as stock,
            (select count(*)::int from app.product_variants v where v.listing_id=l.id) as variant_count
       from app.listings l join app.categories c on c.id=l.category_id where l.business_id=$1 order by l.status, l.created_at desc`, [businessId])).rows;
}

export async function listingEdit(db: Db, listingId: string) {
  const l = (await db.query(
    `select l.*, s.duration_minutes, s.buffer_minutes, s.requires_approval, s.location_label, s.is_online
       from app.listings l left join app.services s on s.listing_id=l.id where l.id=$1`, [listingId])).rows[0];
  const variants = (await db.query(`select v.id, v.name, v.price_sen, v.is_active, coalesce(i.on_hand,0) as on_hand from app.product_variants v left join app.inventory i on i.variant_id=v.id where v.listing_id=$1 order by v.sort_order`, [listingId])).rows;
  const media = (await db.query(`select ma.id, ma.mime_type, ma.alt_text from app.listing_media lm join app.media_assets ma on ma.id=lm.media_id where lm.listing_id=$1 order by lm.position`, [listingId])).rows;
  const adjustments = (await db.query(
    `select sa.created_at, sa.delta, sa.reason, v.name as variant_name, o.public_ref as order_ref from app.stock_adjustments sa join app.product_variants v on v.id=sa.variant_id
       left join app.orders o on o.id=sa.order_id where v.listing_id=$1 order by sa.created_at desc limit 30`, [listingId])).rows;
  return { l, variants, media, adjustments };
}

export async function ordersOf(db: Db, businessId: string, status: string | null) {
  return (await db.query(
    `select o.id, o.public_ref, o.status, o.total_sen, o.placed_at, o.fulfilment, p.display_name as buyer, pay.status as pay_status, pay.method,
            (select count(*)::int from app.order_items oi where oi.order_id=o.id) as items
       from app.orders o join app.profiles p on p.id=o.buyer_id join app.payments pay on pay.order_id=o.id
      where o.business_id=$1 and ($2::text is null or o.status::text=$2) order by o.placed_at desc limit 200`, [businessId, status])).rows;
}

export async function paymentBlock(db: Db, source: { orderId?: string; bookingId?: string }) {
  const p = (await db.query(`select * from app.payments where ${source.orderId ? 'order_id' : 'booking_id'}=$1`, [source.orderId ?? source.bookingId])).rows[0];
  if (!p) return null;
  const [evidence, events, refunds, refundRequests] = await Promise.all([
    db.query(`select e.id, e.reference_text, e.media_id, e.created_at, ma.mime_type from app.payment_evidence e left join app.media_assets ma on ma.id=e.media_id where e.payment_id=$1 order by e.created_at`, [p.id]),
    db.query(`select pe.from_status, pe.to_status, pe.amount_sen, pe.note, pe.created_at, pr.display_name from app.payment_events pe left join app.profiles pr on pr.id=pe.actor_id where pe.payment_id=$1 order by pe.id`, [p.id]),
    db.query(`select amount_sen, reason, created_at from app.refunds where payment_id=$1 order by created_at`, [p.id]),
    db.query(`select id, amount_sen, reason, status, decision_note, created_at from app.refund_requests where payment_id=$1 order by created_at desc`, [p.id]),
  ]);
  return { payment: p, evidence: evidence.rows, events: events.rows, refunds: refunds.rows, refundRequests: refundRequests.rows };
}

export async function orderDetail(db: Db, businessId: string, orderId: string) {
  const o = (await db.query(
    `select o.*, p.display_name as buyer_name, pp.label as pickup_label, d.location_text, d.contact_note, sr.public_ref as request_ref,
            (select count(*)::int from app.disputes ds where ds.order_id=o.id and ds.status='open') as open_disputes
       from app.orders o join app.profiles p on p.id=o.buyer_id left join app.business_pickup_points pp on pp.id=o.pickup_point_id
       left join app.order_deliveries d on d.order_id=o.id left join app.service_requests sr on sr.id=o.service_request_id
      where o.id=$1 and o.business_id=$2`, [orderId, businessId])).rows[0];
  if (!o) return null;
  const items = (await db.query(`select * from app.order_items where order_id=$1`, [orderId])).rows;
  const events = (await db.query(`select e.*, p.display_name from app.order_events e left join app.profiles p on p.id=e.actor_id where order_id=$1 order by e.id`, [orderId])).rows;
  return { o, items, events };
}

export async function bookingsOf(db: Db, businessId: string, when: 'upcoming' | 'past') {
  return (await db.query(
    `select b.id, b.public_ref, b.status, b.starts_at, b.ends_at, b.price_sen, l.title, p.display_name as buyer, pay.status as pay_status
       from app.bookings b join app.listings l on l.id=b.listing_id join app.profiles p on p.id=b.buyer_id join app.payments pay on pay.booking_id=b.id
      where b.business_id=$1 and ${when === 'upcoming' ? `b.ends_at >= now()` : `b.ends_at < now()`}
      order by b.starts_at ${when === 'upcoming' ? 'asc' : 'desc'} limit 200`, [businessId])).rows;
}

export async function bookingDetail(db: Db, businessId: string, bookingId: string) {
  const b = (await db.query(
    `select b.*, l.title, l.id as listing_id, s.duration_minutes, s.location_label, p.display_name as buyer_name
       from app.bookings b join app.listings l on l.id=b.listing_id join app.services s on s.listing_id=l.id join app.profiles p on p.id=b.buyer_id
      where b.id=$1 and b.business_id=$2`, [bookingId, businessId])).rows[0];
  if (!b) return null;
  const events = (await db.query(`select e.*, p.display_name from app.booking_events e left join app.profiles p on p.id=e.actor_id where booking_id=$1 order by e.id`, [bookingId])).rows;
  return { b, events };
}

export async function requestsOf(db: Db, businessId: string) {
  return (await db.query(
    `select sr.id, sr.public_ref, sr.status, sr.created_at, sr.quote_sen, sr.needed_by, l.title, p.display_name as buyer
       from app.service_requests sr join app.listings l on l.id=sr.listing_id join app.profiles p on p.id=sr.buyer_id
      where sr.business_id=$1 order by (sr.status='open') desc, sr.created_at desc limit 200`, [businessId])).rows;
}

export async function requestDetail(db: Db, businessId: string, id: string) {
  return (await db.query(
    `select sr.*, l.title, p.display_name as buyer_name, o.id as order_id, o.public_ref as order_ref
       from app.service_requests sr join app.listings l on l.id=sr.listing_id join app.profiles p on p.id=sr.buyer_id
       left join app.orders o on o.service_request_id=sr.id where sr.id=$1 and sr.business_id=$2`, [id, businessId])).rows[0] ?? null;
}

export async function customersOf(db: Db, businessId: string) {
  return (await db.query(
    `with t as (
       select o.buyer_id, o.total_sen as amount, o.placed_at as at, o.status::text as status from app.orders o where o.business_id=$1
       union all select k.buyer_id, k.price_sen, k.created_at, k.status::text from app.bookings k where k.business_id=$1)
     select p.display_name, t.buyer_id, count(*)::int as transactions,
            coalesce(sum(t.amount) filter (where t.status='completed'),0)::bigint as spent_sen,
            count(*) filter (where t.status='completed')::int as completed, max(t.at) as last_at
       from t join app.profiles p on p.id=t.buyer_id group by p.display_name, t.buyer_id order by last_at desc limit 300`, [businessId])).rows;
}

export async function reviewsOf(db: Db, businessId: string) {
  return (await db.query(
    `select r.id, r.rating, r.body, r.seller_reply, r.created_at, r.is_hidden, r.is_synthetic, p.display_name, l.title as listing_title
       from app.reviews r join app.profiles p on p.id=r.author_id left join app.listings l on l.id=r.listing_id
      where r.business_id=$1 order by r.created_at desc limit 200`, [businessId])).rows;
}

export async function commissionRecords(db: Db, businessId: string) {
  return (await db.query(
    `select cr.*, o.public_ref as order_ref, k.public_ref as booking_ref,
            coalesce((select sum(a.amount_sen) from app.commission_adjustments a where a.commission_record_id=cr.id),0)::bigint as adjustments_sen,
            coalesce((select sum(al.amount_sen) from app.settlement_allocations al join app.settlements s on s.id=al.settlement_id where al.commission_record_id=cr.id and s.status='confirmed'),0)::bigint as settled_sen
       from app.commission_records cr left join app.orders o on o.id=cr.order_id left join app.bookings k on k.id=cr.booking_id
      where cr.business_id=$1 order by cr.created_at desc limit 500`, [businessId])).rows;
}

export async function settlementsOf(db: Db, businessId: string) {
  return (await db.query(`select id, public_ref, amount_sen, reference_text, status, review_note, created_at, reviewed_at, evidence_media_id from app.settlements where business_id=$1 order by created_at desc`, [businessId])).rows;
}

export async function pickupPoints(db: Db, businessId: string) {
  return (await db.query(`select id, label from app.business_pickup_points where business_id=$1 and is_active order by label`, [businessId])).rows;
}

export async function availability(db: Db, businessId: string) {
  const [hours, breaks, blocked, settings, services] = await Promise.all([
    db.query(`select weekday, to_char(start_time,'HH24:MI') as start, to_char(end_time,'HH24:MI') as "end" from app.working_hours where business_id=$1 order by weekday, start_time`, [businessId]),
    db.query(`select weekday, to_char(start_time,'HH24:MI') as start, to_char(end_time,'HH24:MI') as "end" from app.working_breaks where business_id=$1 order by weekday, start_time`, [businessId]),
    db.query(`select id, starts_on, ends_on, note from app.blocked_dates where business_id=$1 and ends_on >= (now() at time zone 'Asia/Kuala_Lumpur')::date order by starts_on`, [businessId]),
    db.query(`select * from app.booking_settings where business_id=$1`, [businessId]),
    db.query(`select l.id, l.title, l.status from app.listings l where l.business_id=$1 and l.type='service_appointment' and l.status<>'removed' order by l.title`, [businessId]),
  ]);
  return { hours: hours.rows, breaks: breaks.rows, blocked: blocked.rows, settings: settings.rows[0] ?? { min_notice_minutes: 120, max_days_ahead: 30, slot_step_minutes: 30 }, services: services.rows };
}

export async function teamOf(db: Db, businessId: string) {
  return (await db.query(`select bm.role, p.display_name, u.email from app.business_members bm join app.profiles p on p.id=bm.user_id join app.users u on u.id=bm.user_id where bm.business_id=$1 order by bm.role desc`, [businessId])).rows;
}

export async function categoriesFor(db: Db) {
  return (await db.query(`select id, name, allowed_types::text[] as allowed_types from app.categories where is_active order by sort_order`)).rows as { id: string; name: string; allowed_types: string[] }[];
}

/** Export rows for CSV. */
export async function exportTransactions(db: Db, businessId: string, from: string, to: string) {
  return (await db.query(
    `select * from (
       select o.public_ref as ref, 'order' as type, o.placed_at as date, o.status::text as status, (o.subtotal_sen - o.discount_sen) as gross_sen, o.delivery_fee_sen,
              p.refunded_sen, p.method::text as payment_method, p.status::text as payment_status, cr.commission_sen,
              coalesce((select sum(amount_sen) from app.commission_adjustments a where a.commission_record_id=cr.id),0) as adjustments_sen
         from app.orders o join app.payments p on p.order_id=o.id left join app.commission_records cr on cr.order_id=o.id
        where o.business_id=$1 and (o.placed_at at time zone 'Asia/Kuala_Lumpur')::date between $2::date and $3::date
       union all
       select k.public_ref, 'booking', k.starts_at, k.status::text, k.price_sen, 0, p.refunded_sen, p.method::text, p.status::text, cr.commission_sen,
              coalesce((select sum(amount_sen) from app.commission_adjustments a where a.commission_record_id=cr.id),0)
         from app.bookings k join app.payments p on p.booking_id=k.id left join app.commission_records cr on cr.booking_id=k.id
        where k.business_id=$1 and (k.starts_at at time zone 'Asia/Kuala_Lumpur')::date between $2::date and $3::date
     ) x order by date`, [businessId, from, to])).rows;
}

export async function exportCommission(db: Db, businessId: string, from: string, to: string) {
  return (await db.query(
    `select cr.created_at, coalesce(o.public_ref, k.public_ref) as ref, cr.gross_sen, cr.discount_sen, cr.refunded_sen, cr.eligible_sen, cr.rate_bps, cr.commission_sen,
            coalesce((select sum(amount_sen) from app.commission_adjustments a where a.commission_record_id=cr.id),0) as adjustments_sen, cr.seller_net_sen, cr.is_synthetic_policy
       from app.commission_records cr left join app.orders o on o.id=cr.order_id left join app.bookings k on k.id=cr.booking_id
      where cr.business_id=$1 and (cr.created_at at time zone 'Asia/Kuala_Lumpur')::date between $2::date and $3::date order by cr.created_at`, [businessId, from, to])).rows;
}
