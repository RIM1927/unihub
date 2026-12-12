import 'server-only';
import type { Db } from '@/lib/db';

export interface Range { from: string; to: string } // local dates inclusive, YYYY-MM-DD

/**
 * Seller analytics computed from transactions. "Sales" = completed orders + completed bookings in range
 * (by completion date, Malaysia time). Gross excludes delivery fees; refunds are subtracted for net.
 */
export async function sellerAnalytics(db: Db, businessId: string, range: Range) {
  const params = [businessId, range.from, range.to];
  const inRange = (col: string) => `(${col} at time zone 'Asia/Kuala_Lumpur')::date between $2::date and $3::date`;
  const summary = await db.query(
    `with o as (select o.id, o.subtotal_sen - o.discount_sen as gross, p.refunded_sen from app.orders o join app.payments p on p.order_id=o.id
                 where o.business_id=$1 and o.status='completed' and ${inRange('o.completed_at')}),
          k as (select k.id, k.price_sen as gross, p.refunded_sen from app.bookings k join app.payments p on p.booking_id=k.id
                 where k.business_id=$1 and k.status='completed' and ${inRange('k.completed_at')}),
          placed as (select status from app.orders where business_id=$1 and ${inRange('placed_at')}),
          booked as (select status from app.bookings where business_id=$1 and ${inRange('created_at')}),
          comm as (select coalesce(sum(cr.commission_sen),0) + coalesce(sum((select coalesce(sum(a.amount_sen),0) from app.commission_adjustments a where a.commission_record_id=cr.id)),0) as c
                     from app.commission_records cr where cr.business_id=$1 and ${inRange('cr.created_at')})
     select (select count(*)::int from o) as orders_completed,
            (select count(*)::int from k) as bookings_completed,
            (select coalesce(sum(gross),0)::bigint from o) + (select coalesce(sum(gross),0)::bigint from k) as gross_sen,
            (select coalesce(sum(refunded_sen),0)::bigint from o) + (select coalesce(sum(refunded_sen),0)::bigint from k) as refunds_sen,
            (select c::bigint from comm) as commission_sen,
            (select count(*)::int from placed) as orders_placed,
            (select count(*)::int from placed where status in ('cancelled','rejected','expired')) as orders_cancelled,
            (select count(*)::int from booked) as bookings_made,
            (select count(*)::int from booked where status in ('cancelled_by_buyer','cancelled_by_seller','declined','expired','no_show')) as bookings_cancelled`, params);
  const s = summary.rows[0];
  const net = s.gross_sen - s.refunds_sen - s.commission_sen;

  const trend = await db.query(
    `with days as (select generate_series($2::date, $3::date, interval '1 day')::date d),
          t as (select (o.completed_at at time zone 'Asia/Kuala_Lumpur')::date d, o.subtotal_sen - o.discount_sen g from app.orders o where o.business_id=$1 and o.status='completed'
                union all select (k.completed_at at time zone 'Asia/Kuala_Lumpur')::date, k.price_sen from app.bookings k where k.business_id=$1 and k.status='completed')
     select to_char(days.d,'YYYY-MM-DD') as day, coalesce(sum(t.g),0)::bigint as gross_sen, count(t.g)::int as count
       from days left join t on t.d = days.d group by days.d order by days.d`, params);

  const top = await db.query(
    `select l.id, l.title, l.type, sum(x.gross)::bigint as gross_sen, sum(x.n)::int as units from (
        select oi.listing_id, oi.line_total_sen as gross, oi.quantity as n from app.order_items oi join app.orders o on o.id=oi.order_id
         where o.business_id=$1 and o.status='completed' and ${inRange('o.completed_at')}
        union all select k.listing_id, k.price_sen, 1 from app.bookings k where k.business_id=$1 and k.status='completed' and ${inRange('k.completed_at')}
     ) x join app.listings l on l.id = x.listing_id group by l.id, l.title, l.type order by gross_sen desc limit 8`, params);

  const byCategory = await db.query(
    `select c.name, sum(x.gross)::bigint as gross_sen from (
        select oi.listing_id, oi.line_total_sen as gross from app.order_items oi join app.orders o on o.id=oi.order_id where o.business_id=$1 and o.status='completed' and ${inRange('o.completed_at')}
        union all select k.listing_id, k.price_sen from app.bookings k where k.business_id=$1 and k.status='completed' and ${inRange('k.completed_at')}
     ) x join app.listings l on l.id=x.listing_id join app.categories c on c.id=l.category_id group by c.name order by gross_sen desc`, params);

  return {
    ...s,
    net_sen: net,
    average_order_value_sen: s.orders_completed + s.bookings_completed ? Math.round(s.gross_sen / (s.orders_completed + s.bookings_completed)) : 0,
    order_cancellation_rate: s.orders_placed ? s.orders_cancelled / s.orders_placed : null,
    booking_cancellation_rate: s.bookings_made ? s.bookings_cancelled / s.bookings_made : null,
    trend: trend.rows, top: top.rows, byCategory: byCategory.rows,
  };
}

/** Platform / campus analytics from stored records. `universities` null = all. */
export async function platformAnalytics(db: Db, universities: string[] | null) {
  const r = await db.query(
    `select u.id, u.short_name, u.name,
            (select count(*)::int from app.university_memberships m where m.university_id=u.id and m.status='approved') as verified_students,
            (select count(*)::int from app.seller_businesses b where b.university_id=u.id and b.status='approved') as businesses,
            (select count(*)::int from app.listings l where l.university_id=u.id and l.status='active') as listings,
            (select count(*)::int from app.orders o where o.university_id=u.id) as orders,
            (select count(*)::int from app.orders o where o.university_id=u.id and o.status='completed') as orders_completed,
            (select count(*)::int from app.bookings k where k.university_id=u.id) as bookings,
            (select coalesce(sum(p.amount_sen),0)::bigint from app.payments p where p.university_id=u.id and p.status in ('confirmed','refunded')) as confirmed_payments_sen,
            (select coalesce(sum(commission_sen),0)::bigint from app.commission_records cr where cr.university_id=u.id) as commission_sen,
            (select count(*)::int from app.verification_requests v where v.university_id=u.id and v.status='pending') as pending_verifications,
            (select count(*)::int from app.reports rp where rp.university_id=u.id and rp.status='open') as open_reports,
            (select count(*)::int from app.disputes d where d.university_id=u.id and d.status='open') as open_disputes
       from app.universities u where ($1::uuid[] is null or u.id = any($1::uuid[])) order by u.name`, [universities]);
  return r.rows;
}
