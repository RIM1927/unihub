import Link from 'next/link';
import { read } from '@/lib/db';
import { listOrders, scopeOf, universitiesInScope } from '@/server/admin-queries';
import { AdminShell, FilterBar, hrefWith, pageNum, sp, staff, when, type SP } from '@/components/admin/kit';
import { EmptyState, PageHeader, Pagination, Price, StatusTag } from '@/components/ui';

const STATUSES: [string, string][] = ['pending_acceptance', 'accepted', 'preparing', 'ready_for_pickup', 'out_for_delivery', 'completed', 'rejected', 'cancelled', 'expired'].map((s) => [s, s.replace(/_/g, ' ')]);

export default async function Orders({ searchParams }: { searchParams: SP }) {
  const actor = await staff('/admin/orders');
  const s = await searchParams;
  const values = { q: sp(s.q), status: sp(s.status), uni: sp(s.uni), from: sp(s.from), to: sp(s.to) };
  const page = pageNum(s.page);
  const scope = scopeOf(actor, 'order.oversee');
  const { list, unis } = await read({ userId: actor.id }, async (db) => ({ list: await listOrders(db, scope, { ...values, page }), unis: await universitiesInScope(db, scope) }));
  return (
    <AdminShell actor={actor} active="/admin/orders">
      <PageHeader eyebrow="Oversight" title="Orders">Read-only view of orders in your scope. Changes happen through the buyer, seller or a dispute.</PageHeader>
      <FilterBar action="/admin/orders" values={values} fields={[
        { name: 'q', label: 'Reference, buyer or business' },
        { name: 'status', label: 'Status', type: 'select', options: STATUSES },
        { name: 'uni', label: 'University', type: 'select', options: unis.map((u) => [u.id, u.short_name]) },
        { name: 'from', label: 'Placed from', type: 'date' }, { name: 'to', label: 'Placed to', type: 'date' },
      ]} />
      {list.rows.length === 0 ? <EmptyState title="No orders match." /> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Order</th><th>Placed</th><th>Business</th><th>Buyer</th><th>Total</th><th>Payment</th><th>Status</th></tr></thead>
            <tbody>{list.rows.map((o) => (
              <tr key={o.id}>
                <td><Link className="link font-semibold" href={`/admin/orders/${o.id}`}>{o.public_ref}</Link><div className="text-[0.8125rem] text-muted">{o.short_name}</div></td>
                <td className="whitespace-nowrap">{when(o.placed_at)}</td><td>{o.business_name}</td><td>{o.buyer_email}</td><td><Price sen={o.total_sen} /></td>
                <td>{o.payment_status && <StatusTag status={o.payment_status} />}<div className="text-[0.8125rem] text-muted">{o.method === 'cash' ? 'Cash' : 'DuitNow QR'}</div></td>
                <td><StatusTag status={o.status} /></td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
      <Pagination page={page} hasMore={list.hasMore} makeHref={(p) => hrefWith('/admin/orders', values, p)} />
    </AdminShell>
  );
}
