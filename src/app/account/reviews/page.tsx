import Link from 'next/link';
import { requireActor } from '@/lib/session';
import { read } from '@/lib/db';
import { formatDateTime } from '@/lib/time';
import { PageHeader } from '@/components/ui';

export const metadata = { title: 'Reviews' };

export default async function MyReviews() {
  const actor = await requireActor('/account/reviews');
  const d = await read({ userId: actor.id }, async (db) => ({
    mine: (await db.query(`select r.*, b.name, l.title from app.reviews r join app.seller_businesses b on b.id=r.business_id left join app.listings l on l.id=r.listing_id where r.author_id=$1 order by r.created_at desc`, [actor.id])).rows,
    due: (await db.query(
      `select 'order' as kind, o.id, o.public_ref, b.name, o.completed_at from app.orders o join app.seller_businesses b on b.id=o.business_id
        where o.buyer_id=$1 and o.status='completed' and o.completed_at > now() - interval '7 days' and not exists (select 1 from app.reviews r where r.order_id=o.id)
       union all
       select 'booking', k.id, k.public_ref, b.name, k.completed_at from app.bookings k join app.seller_businesses b on b.id=k.business_id
        where k.buyer_id=$1 and k.status='completed' and k.completed_at > now() - interval '7 days' and not exists (select 1 from app.reviews r where r.booking_id=k.id)
       order by completed_at desc`, [actor.id])).rows,
  }));
  return (
    <>
      <PageHeader eyebrow="Reviews" title="Your reviews">You can review each completed order or appointment once, within 7 days.</PageHeader>
      {d.due.length > 0 && (
        <section className="mb-10"><h2 className="text-xl">Waiting for your review</h2>
          <ul>{d.due.map((x) => <li key={x.id} className="flex items-center justify-between border-b border-line py-3"><span>{x.name} <span className="text-sm text-muted">{x.public_ref}</span></span>
            <Link className="btn btn-secondary btn-sm" href={`/account/${x.kind === 'order' ? 'orders' : 'bookings'}/${x.id}`}>Write review</Link></li>)}</ul></section>
      )}
      <section><h2 className="text-xl">Written</h2>
        {d.mine.length ? <ul>{d.mine.map((r) => <li key={r.id} className="border-b border-line py-4"><p className="text-sm text-muted">{r.name}{r.title ? ` · ${r.title}` : ''} · {formatDateTime(r.created_at)}{r.is_hidden ? ' · hidden by a moderator' : ''}</p>
          <p className="mt-1"><span className="font-bold text-navy">{'★'.repeat(r.rating)}</span> {r.body}</p>{r.seller_reply && <p className="mt-2 border-l-2 border-navy pl-3 text-sm">Seller: {r.seller_reply}</p>}</li>)}</ul>
          : <p className="mt-2 text-muted">You haven’t written any reviews.</p>}
      </section>
    </>
  );
}
