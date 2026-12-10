import Link from 'next/link';
import { read } from '@/lib/db';
import { listBookings, scopeOf, universitiesInScope } from '@/server/admin-queries';
import { AdminShell, FilterBar, hrefWith, pageNum, sp, staff, when, type SP } from '@/components/admin/kit';
import { EmptyState, PageHeader, Pagination, Price, StatusTag } from '@/components/ui';

const STATUSES: [string, string][] = ['pending_approval', 'confirmed', 'completed', 'no_show', 'declined', 'cancelled_by_buyer', 'cancelled_by_seller', 'expired'].map((s) => [s, s.replace(/_/g, ' ')]);

export default async function Bookings({ searchParams }: { searchParams: SP }) {
  const actor = await staff('/admin/bookings');
  const s = await searchParams;
  const values = { q: sp(s.q), status: sp(s.status), uni: sp(s.uni), from: sp(s.from), to: sp(s.to) };
  const page = pageNum(s.page);
  const scope = scopeOf(actor, 'order.oversee');
  const { list, unis } = await read({ userId: actor.id }, async (db) => ({ list: await listBookings(db, scope, { ...values, page }), unis: await universitiesInScope(db, scope) }));
  return (
    <AdminShell actor={actor} active="/admin/bookings">
      <PageHeader eyebrow="Oversight" title="Bookings">Read-only view of appointments in your scope. Times are Malaysia time.</PageHeader>
      <FilterBar action="/admin/bookings" values={values} fields={[
        { name: 'q', label: 'Reference, buyer or business' },
        { name: 'status', label: 'Status', type: 'select', options: STATUSES },
        { name: 'uni', label: 'University', type: 'select', options: unis.map((u) => [u.id, u.short_name]) },
        { name: 'from', label: 'Starts from', type: 'date' }, { name: 'to', label: 'Starts to', type: 'date' },
      ]} />
      {list.rows.length === 0 ? <EmptyState title="No bookings match." /> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Booking</th><th>Starts</th><th>Service</th><th>Buyer</th><th>Price</th><th>Payment</th><th>Status</th></tr></thead>
            <tbody>{list.rows.map((k) => (
              <tr key={k.id}>
                <td><Link className="link font-semibold" href={`/admin/bookings/${k.id}`}>{k.public_ref}</Link><div className="text-[0.8125rem] text-muted">{k.short_name}</div></td>
                <td className="whitespace-nowrap">{when(k.starts_at)}</td><td>{k.title}<div className="text-[0.8125rem] text-muted">{k.business_name}</div></td>
                <td>{k.buyer_email}</td><td><Price sen={k.price_sen} /></td><td>{k.payment_status && <StatusTag status={k.payment_status} />}</td><td><StatusTag status={k.status} /></td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
      <Pagination page={page} hasMore={list.hasMore} makeHref={(p) => hrefWith('/admin/bookings', values, p)} />
    </AdminShell>
  );
}
