import Link from 'next/link';
import { requireActor } from '@/lib/session';
import { read } from '@/lib/db';
import { formatDateTime } from '@/lib/time';
import { PageHeader, Price, StatusTag, Stat } from '@/components/ui';
import { ActionButton } from '@/components/forms';
import { resendVerification } from '@/actions/session';

export const metadata = { title: 'My account' };

export default async function AccountOverview() {
  const actor = await requireActor('/account');
  const d = await read({ userId: actor.id }, async (db) => ({
    orders: (await db.query(`select o.id, o.public_ref, o.status, o.total_sen, o.placed_at, b.name from app.orders o join app.seller_businesses b on b.id=o.business_id where o.buyer_id=$1 order by o.placed_at desc limit 5`, [actor.id])).rows,
    bookings: (await db.query(`select k.id, k.public_ref, k.status, k.starts_at, l.title from app.bookings k join app.listings l on l.id=k.listing_id where k.buyer_id=$1 and k.starts_at > now() and k.status in ('pending_approval','confirmed') order by k.starts_at limit 5`, [actor.id])).rows,
    spent: (await db.query(`select coalesce(sum(amount_sen - refunded_sen),0)::bigint s, count(*)::int n from app.payments where buyer_id=$1 and status in ('confirmed','refunded')`, [actor.id])).rows[0],
    toReview: (await db.query(`select count(*)::int n from app.orders o where o.buyer_id=$1 and o.status='completed' and not exists (select 1 from app.reviews r where r.order_id=o.id)`, [actor.id])).rows[0].n,
  }));
  const verified = actor.memberships.filter((m) => m.status === 'approved');
  return (
    <>
      <PageHeader eyebrow="Overview" title={`Hello, ${actor.displayName.split(' ')[0]}`} />
      {!actor.emailVerified && (
        <div className="notice notice-warn mb-6 flex flex-wrap items-center justify-between gap-3">
          <span>Confirm your email address ({actor.email}) to start using UniHub.</span>
          <ActionButton action={resendVerification} fields={{}} label="Resend link" className="btn btn-secondary btn-sm" />
        </div>
      )}
      {actor.emailVerified && verified.length === 0 && (
        <p className="notice mb-6">You can browse, but ordering, booking and selling need a verified student affiliation. <Link href="/account/verification" className="link font-semibold">Verify now</Link></p>
      )}
      <div className="grid gap-6 sm:grid-cols-3">
        <Stat label="Verified at" value={verified.map((m) => m.shortName).join(', ') || '—'} />
        <Stat label="Paid to sellers" value={<Price sen={d.spent.s} />} hint={`${d.spent.n} confirmed payments`} />
        <Stat label="Waiting for your review" value={d.toReview} />
      </div>
      <div className="mt-12 grid gap-10 xl:grid-cols-2">
        <section>
          <div className="flex items-baseline justify-between border-b-2 border-navy pb-2"><h2 className="text-xl">Recent orders</h2><Link className="btn btn-quiet" href="/account/orders">All</Link></div>
          {d.orders.length ? <ul>{d.orders.map((o) => (
            <li key={o.id} className="border-b border-line py-3"><Link href={`/account/orders/${o.id}`} className="flex flex-wrap items-center justify-between gap-2 hover:underline">
              <span><span className="font-semibold">{o.name}</span> <span className="text-sm text-muted">{o.public_ref} · {formatDateTime(o.placed_at)}</span></span>
              <span className="flex items-center gap-3"><Price sen={o.total_sen} /><StatusTag status={o.status} /></span></Link></li>))}</ul>
            : <p className="py-4 text-muted">No orders yet. <Link className="link" href="/marketplace">Browse your campus</Link></p>}
        </section>
        <section>
          <div className="flex items-baseline justify-between border-b-2 border-navy pb-2"><h2 className="text-xl">Upcoming appointments</h2><Link className="btn btn-quiet" href="/account/bookings">All</Link></div>
          {d.bookings.length ? <ul>{d.bookings.map((b) => (
            <li key={b.id} className="border-b border-line py-3"><Link href={`/account/bookings/${b.id}`} className="flex flex-wrap items-center justify-between gap-2 hover:underline">
              <span><span className="font-semibold">{b.title}</span> <span className="text-sm text-muted">{formatDateTime(b.starts_at)}</span></span><StatusTag status={b.status} /></Link></li>))}</ul>
            : <p className="py-4 text-muted">Nothing booked.</p>}
        </section>
      </div>
    </>
  );
}
