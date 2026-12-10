import Link from 'next/link';
import { studio } from '@/components/studio/context';
import { read } from '@/lib/db';
import { sellerAnalytics } from '@/server/analytics';
import { addDays, formatDate, localDateOf } from '@/lib/time';
import { PageHeader, Price, Stat, EmptyState } from '@/components/ui';
import { NoBusiness } from '@/components/studio/parts';
import { SalesChart } from '@/components/studio/sales-chart';

export const metadata = { title: 'Analytics' };
const D = /^\d{4}-\d{2}-\d{2}$/;
const pct = (x: number | null) => (x === null ? '—' : `${Math.round(x * 1000) / 10}%`);

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const sp = await searchParams;
  const today = localDateOf(new Date());
  let to = sp.to && D.test(sp.to) ? sp.to : today;
  let from = sp.from && D.test(sp.from) ? sp.from : addDays(to, -29);
  if (from > to) [from, to] = [to, from];
  if (from < addDays(to, -366)) from = addDays(to, -366);
  const { actor, biz } = await studio('/studio/analytics');
  if (!biz) return <NoBusiness />;
  const a = await read({ userId: actor.id }, (db) => sellerAnalytics(db, biz.id, { from, to }));
  const presets: [string, number][] = [['7 days', 6], ['30 days', 29], ['90 days', 89]];
  const empty = a.orders_completed + a.bookings_completed === 0;

  return (
    <div className="space-y-10">
      <PageHeader eyebrow="Performance" title="Analytics"
        actions={<a className="btn btn-secondary btn-sm" href={`/studio/export?b=${biz.id}&kind=transactions&from=${from}&to=${to}`}>Export this range</a>}>
        Calculated from your completed orders and appointments ({formatDate(from)} – {formatDate(to)}, Malaysia time). Gross excludes delivery fees.
      </PageHeader>
      <form className="flex flex-wrap items-end gap-3">
        <div><label className="label" htmlFor="from">From</label><input id="from" name="from" type="date" className="input" defaultValue={from} max={today} /></div>
        <div><label className="label" htmlFor="to">To</label><input id="to" name="to" type="date" className="input" defaultValue={to} max={today} /></div>
        <button className="btn btn-secondary">Apply</button>
        <span className="flex gap-2">{presets.map(([l, n]) => <Link key={l} className="btn btn-quiet" href={`/studio/analytics?from=${addDays(today, -n)}&to=${today}`}>{l}</Link>)}</span>
      </form>

      <section className="grid grid-cols-2 gap-6 md:grid-cols-4" aria-label="Summary">
        <Stat label="Gross sales" value={<Price sen={a.gross_sen} />} />
        <Stat label="Refunds" value={<Price sen={a.refunds_sen} />} />
        <Stat label="Commission owed" value={<Price sen={a.commission_sen} />} />
        <Stat label="Net earnings" value={<Price sen={a.net_sen} />} hint="Gross − refunds − commission" />
        <Stat label="Orders completed" value={a.orders_completed} hint={`${a.orders_placed} placed`} />
        <Stat label="Appointments completed" value={a.bookings_completed} hint={`${a.bookings_made} booked`} />
        <Stat label="Average order value" value={<Price sen={a.average_order_value_sen} />} />
        <Stat label="Cancellation rate" value={pct(a.order_cancellation_rate)} hint={`Bookings: ${pct(a.booking_cancellation_rate)}`} />
      </section>

      <section aria-labelledby="trend">
        <h2 id="trend" className="mb-3 text-xl">Daily sales</h2>
        {empty ? <EmptyState title="No completed sales in this range">Try a longer range.</EmptyState> : (
          <>
            <SalesChart data={a.trend} />
            <details className="mt-3">
              <summary className="cursor-pointer text-sm font-semibold text-navy">Show as table</summary>
              <div className="table-wrap mt-2 max-h-80 overflow-y-auto">
                <table className="table">
                  <caption className="sr-only">Daily gross sales</caption>
                  <thead><tr><th>Day</th><th className="text-right">Sales</th><th className="text-right">Gross</th></tr></thead>
                  <tbody>{(a.trend as { day: string; count: number; gross_sen: number }[]).filter((d) => d.count > 0).map((d) => <tr key={d.day}><td>{formatDate(d.day)}</td><td className="text-right tabular">{d.count}</td><td className="text-right"><Price sen={d.gross_sen} /></td></tr>)}</tbody>
                </table>
              </div>
            </details>
          </>
        )}
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="top">
          <h2 id="top" className="mb-3 text-xl">Best performers</h2>
          {a.top.length === 0 ? <p className="text-muted">No data.</p> : (
            <table className="table">
              <thead><tr><th>Listing</th><th className="text-right">Units</th><th className="text-right">Gross</th></tr></thead>
              <tbody>{a.top.map((t: { id: string; title: string; type: string; units: number; gross_sen: number }) => (
                <tr key={t.id}><td><Link className="link" href={`/studio/listings/${t.id}`}>{t.title}</Link><span className="block text-sm text-muted">{t.type === 'product' ? 'Product' : t.type === 'service_appointment' ? 'Service' : 'Custom'}</span></td>
                  <td className="text-right tabular">{t.units}</td><td className="text-right"><Price sen={t.gross_sen} /></td></tr>
              ))}</tbody>
            </table>
          )}
        </section>
        <section aria-labelledby="cat">
          <h2 id="cat" className="mb-3 text-xl">Revenue by category</h2>
          {a.byCategory.length === 0 ? <p className="text-muted">No data.</p> : (
            <ul className="space-y-3">
              {a.byCategory.map((c: { name: string; gross_sen: number }) => {
                const share = a.gross_sen ? Math.round((c.gross_sen / a.gross_sen) * 100) : 0;
                return (
                  <li key={c.name}>
                    <div className="flex justify-between text-sm"><span className="font-semibold">{c.name}</span><span><Price sen={c.gross_sen} /> · {share}%</span></div>
                    <div className="mt-1 h-2 bg-steel" aria-hidden="true"><div className="h-2 bg-navy" style={{ width: `${share}%` }} /></div>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-6 text-sm"><Link className="link" href="/studio/orders?status=completed">See completed orders</Link> · <Link className="link" href="/studio/bookings?view=past">Past appointments</Link></p>
        </section>
      </div>
    </div>
  );
}
