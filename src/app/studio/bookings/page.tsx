import Link from 'next/link';
import { studio } from '@/components/studio/context';
import { read } from '@/lib/db';
import { bookingsOf } from '@/server/studio-queries';
import { EmptyState, PageHeader, Price, StatusTag } from '@/components/ui';
import { NoBusiness } from '@/components/studio/parts';
import { formatDate, formatTime, localDateOf } from '@/lib/time';

export const metadata = { title: 'Appointments' };

export default async function BookingsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams;
  const when = view === 'past' ? 'past' : 'upcoming';
  const { actor, biz } = await studio('/studio/bookings');
  if (!biz) return <NoBusiness />;
  const rows = await read({ userId: actor.id }, (db) => bookingsOf(db, biz.id, when));
  const days = new Map<string, typeof rows>();
  for (const r of rows) { const d = localDateOf(new Date(r.starts_at)); days.set(d, [...(days.get(d) ?? []), r]); }
  return (
    <div>
      <PageHeader eyebrow="Appointments" title={when === 'upcoming' ? 'Upcoming appointments' : 'Past appointments'}
        actions={<><Link className="btn btn-secondary btn-sm" href="/studio/availability">Availability</Link>
          <Link className="btn btn-secondary btn-sm" href={when === 'upcoming' ? '/studio/bookings?view=past' : '/studio/bookings'}>{when === 'upcoming' ? 'Past' : 'Upcoming'}</Link></>} />
      {rows.length === 0 ? <EmptyState title={when === 'upcoming' ? 'No upcoming appointments' : 'No past appointments'}>Bookings for your appointment services appear here, grouped by day.</EmptyState> : (
        <div className="space-y-8">
          {[...days.entries()].map(([d, list]) => (
            <section key={d} aria-label={formatDate(d)}>
              <h2 className="mb-2 border-b-2 border-navy pb-1 text-lg">{formatDate(d)}</h2>
              <ul className="divide-y divide-line">
                {list.map((b) => (
                  <li key={b.id}>
                    <Link href={`/studio/bookings/${b.id}`} className="grid grid-cols-[5.5rem_1fr_auto] items-start gap-3 py-3 hover:bg-white sm:grid-cols-[6rem_1fr_auto_auto]">
                      <span className="font-display text-lg text-navy tabular">{formatTime(b.starts_at)}</span>
                      <span><span className="font-semibold">{b.title}</span><span className="block text-sm text-muted">{b.buyer} · {b.public_ref}</span></span>
                      <span className="hidden sm:block"><Price sen={b.price_sen} /></span>
                      <span className="flex flex-col items-end gap-1"><StatusTag status={b.status} />{b.pay_status !== 'pending' && <StatusTag status={b.pay_status} label={`paid · ${b.pay_status}`} />}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
