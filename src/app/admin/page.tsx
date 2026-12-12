import Link from 'next/link';
import { read } from '@/lib/db';
import { platformAnalytics } from '@/server/analytics';
import { queueCounts, scopeOf } from '@/server/admin-queries';
import { AdminShell, staff } from '@/components/admin/kit';
import { PageHeader, Price, Stat } from '@/components/ui';

export default async function AdminOverview() {
  const actor = await staff('/admin');
  const scope = scopeOf(actor, 'analytics.read');
  const { rows, counts } = await read({ userId: actor.id }, async (db) => ({
    rows: scope && scope.length === 0 ? [] : await platformAnalytics(db, scope),
    counts: await queueCounts(db, actor),
  }));
  const keys = ['verified_students', 'businesses', 'listings', 'orders', 'orders_completed', 'bookings', 'confirmed_payments_sen', 'commission_sen', 'pending_verifications', 'open_reports', 'open_disputes'] as const;
  const total = Object.fromEntries(keys.map((k) => [k, rows.reduce((a, r) => a + Number(r[k] ?? 0), 0)]));
  const queues: [string, string, number][] = [
    ['Verifications waiting', '/admin/verifications?status=pending', counts.verifications],
    ['Businesses to review', '/admin/businesses?status=submitted', counts.businesses],
    ['Open reports', '/admin/reports?status=open', counts.reports],
    ['Open disputes', '/admin/disputes?status=open', counts.disputes],
    ['Settlements to review', '/admin/settlements?status=submitted', counts.settlements],
  ];
  return (
    <AdminShell actor={actor} active="/admin">
      <PageHeader eyebrow="Administration" title="Overview">
        Figures come from stored records{scope ? ' for the universities you moderate' : ' across all universities'}. Synthetic demo data is included in development databases.
      </PageHeader>
      <section aria-labelledby="queues" className="mb-10">
        <h2 id="queues" className="sr-only">Work queues</h2>
        <div className="grid grid-cols-2 gap-6 md:grid-cols-5">
          {queues.map(([label, href, n]) => (
            <Link key={href} href={href} className="block hover:bg-white"><Stat label={label} value={n} /></Link>
          ))}
        </div>
      </section>
      <section aria-labelledby="by-uni">
        <h2 id="by-uni" className="mb-3 text-xl">By university</h2>
        {rows.length === 0 ? <p className="text-muted">No universities in your scope.</p> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr>
                <th>University</th><th>Verified students</th><th>Businesses</th><th>Listings</th><th>Orders</th><th>Completed</th><th>Bookings</th>
                <th>Confirmed payments</th><th>Commission</th><th>Pending verif.</th><th>Open reports</th><th>Open disputes</th>
              </tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td><Link className="link" href={`/admin/universities/${r.id}`}>{r.short_name}</Link></td>
                    <td>{r.verified_students}</td><td>{r.businesses}</td><td>{r.listings}</td><td>{r.orders}</td><td>{r.orders_completed}</td><td>{r.bookings}</td>
                    <td><Price sen={r.confirmed_payments_sen} /></td><td><Price sen={r.commission_sen} /></td>
                    <td>{r.pending_verifications}</td><td>{r.open_reports}</td><td>{r.open_disputes}</td>
                  </tr>
                ))}
                <tr className="font-bold">
                  <td>Total</td><td>{total.verified_students}</td><td>{total.businesses}</td><td>{total.listings}</td><td>{total.orders}</td><td>{total.orders_completed}</td><td>{total.bookings}</td>
                  <td><Price sen={total.confirmed_payments_sen} /></td><td><Price sen={total.commission_sen} /></td>
                  <td>{total.pending_verifications}</td><td>{total.open_reports}</td><td>{total.open_disputes}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
        <p className="hint mt-3">Commission totals include records created under synthetic development policies. UniHub does not hold payment funds; amounts are recorded, not collected.</p>
      </section>
    </AdminShell>
  );
}
