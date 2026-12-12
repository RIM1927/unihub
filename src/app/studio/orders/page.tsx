import Link from 'next/link';
import { studio } from '@/components/studio/context';
import { read } from '@/lib/db';
import { ordersOf } from '@/server/studio-queries';
import { EmptyState, PageHeader, Price, StatusTag } from '@/components/ui';
import { NoBusiness } from '@/components/studio/parts';
import { formatDateTime } from '@/lib/time';

export const metadata = { title: 'Orders' };
const FILTERS = [['', 'All'], ['pending_acceptance', 'New'], ['accepted', 'Accepted'], ['preparing', 'Preparing'], ['ready_for_pickup', 'Ready'], ['out_for_delivery', 'Out for delivery'], ['completed', 'Completed'], ['cancelled', 'Cancelled']] as const;

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const s = FILTERS.some(([k]) => k && k === status) ? status! : null;
  const { actor, biz } = await studio('/studio/orders');
  if (!biz) return <NoBusiness />;
  const rows = await read({ userId: actor.id }, (db) => ordersOf(db, biz.id, s));
  return (
    <div>
      <PageHeader eyebrow="Sales" title="Orders" actions={<a className="btn btn-secondary btn-sm" href={`/studio/export?b=${biz.id}&kind=transactions`}>Export CSV</a>} />
      <nav aria-label="Filter orders" className="mb-5 flex flex-wrap gap-2">
        {FILTERS.map(([k, label]) => (
          <Link key={k} href={k ? `/studio/orders?status=${k}` : '/studio/orders'} aria-current={(s ?? '') === k ? 'page' : undefined}
            className={`btn btn-sm ${(s ?? '') === k ? 'btn-primary' : 'btn-secondary'}`}>{label}</Link>
        ))}
      </nav>
      {rows.length === 0 ? <EmptyState title={s ? 'No orders with this status' : 'No orders yet'}>Orders from your storefront appear here.</EmptyState> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Order</th><th>Buyer</th><th>Placed</th><th>Fulfilment</th><th>Status</th><th>Payment</th><th className="text-right">Total</th></tr></thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.id}>
                  <td><Link className="link font-semibold" href={`/studio/orders/${o.id}`}>{o.public_ref}</Link><div className="text-sm text-muted">{o.items} item{o.items === 1 ? '' : 's'}</div></td>
                  <td>{o.buyer}</td>
                  <td className="whitespace-nowrap">{formatDateTime(o.placed_at)}</td>
                  <td>{o.fulfilment === 'campus_pickup' ? 'Pickup' : 'Delivery'}</td>
                  <td><StatusTag status={o.status} /></td>
                  <td><StatusTag status={o.pay_status} label={`${o.method === 'cash' ? 'Cash' : 'DuitNow'} · ${o.pay_status}`} /></td>
                  <td className="text-right"><Price sen={o.total_sen} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
