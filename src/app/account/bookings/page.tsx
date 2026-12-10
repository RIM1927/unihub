import Link from 'next/link';
import { requireActor } from '@/lib/session';
import { read } from '@/lib/db';
import { formatDateTime } from '@/lib/time';
import { EmptyState, PageHeader, Price, StatusTag } from '@/components/ui';

export const metadata = { title: 'Appointments' };

export default async function Bookings() {
  const actor = await requireActor('/account/bookings');
  const rows: Row[] = await read({ userId: actor.id }, async (db) => (await db.query(
    `select k.id, k.public_ref, k.status, k.starts_at, k.price_sen, l.title, b.name, (k.starts_at > now() and k.status in ('pending_approval','confirmed')) as upcoming
       from app.bookings k join app.listings l on l.id=k.listing_id join app.seller_businesses b on b.id=k.business_id
      where k.buyer_id=$1 order by upcoming desc, case when k.starts_at > now() then k.starts_at end asc, k.starts_at desc limit 100`, [actor.id])).rows);
  const upcoming = rows.filter((r) => r.upcoming), past = rows.filter((r) => !r.upcoming);
  return (
    <>
      <PageHeader eyebrow="Appointments" title="Your appointments" />
      {!rows.length && <EmptyState title="No appointments yet" action={<Link href="/marketplace" className="btn btn-primary">Find a service</Link>}>Book nails, haircuts, tutoring and photography sessions from students on your campus.</EmptyState>}
      {upcoming.length > 0 && <section><h2 className="mb-2 text-xl">Upcoming</h2><BookingList items={upcoming} /></section>}
      {past.length > 0 && <section className="mt-10"><h2 className="mb-2 text-xl">History</h2><BookingList items={past} /></section>}
    </>
  );
}

type Row = { id: string; public_ref: string; status: string; starts_at: string; price_sen: number; title: string; name: string; upcoming: boolean };
function BookingList({ items }: { items: Row[] }) {
  return (
    <ul>{items.map((b) => (
      <li key={b.id} className="border-b border-line py-4">
        <Link href={`/account/bookings/${b.id}`} className="grid gap-1 hover:underline md:grid-cols-[12rem_1fr_auto_auto] md:items-center md:gap-6">
          <span className="font-display text-lg text-navy tabular">{formatDateTime(b.starts_at)}</span>
          <span><span className="font-semibold">{b.title}</span> <span className="text-sm text-muted">· {b.name}</span></span>
          <Price sen={b.price_sen} /><StatusTag status={b.status} />
        </Link>
      </li>))}</ul>
  );
}
