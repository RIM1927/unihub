import Link from 'next/link';
import { requireActor } from '@/lib/session';
import { read } from '@/lib/db';
import { formatDateTime } from '@/lib/time';
import { EmptyState, PageHeader, Price, StatusTag } from '@/components/ui';

export const metadata = { title: 'Orders' };

export default async function Orders({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const actor = await requireActor('/account/orders');
  const { status } = await searchParams;
  const filter = status === 'open' ? `and o.status in ('pending_acceptance','accepted','preparing','ready_for_pickup','out_for_delivery')` : status === 'done' ? `and o.status not in ('pending_acceptance','accepted','preparing','ready_for_pickup','out_for_delivery')` : '';
  const rows = await read({ userId: actor.id }, async (db) => (await db.query(
    `select o.id, o.public_ref, o.status, o.total_sen, o.placed_at, o.fulfilment, b.name, p.status as pay_status,
            (select string_agg(title_snapshot || ' ×' || quantity, ', ') from app.order_items where order_id=o.id) as items
       from app.orders o join app.seller_businesses b on b.id=o.business_id join app.payments p on p.order_id=o.id
      where o.buyer_id=$1 ${filter} order by o.placed_at desc limit 100`, [actor.id])).rows);
  return (
    <>
      <PageHeader eyebrow="Orders" title="Your orders" />
      <nav className="mb-4 flex gap-2 text-sm" aria-label="Filter">
        {[['', 'All'], ['open', 'In progress'], ['done', 'Finished']].map(([v, l]) => <Link key={v} href={v ? `?status=${v}` : '?'} className={`btn btn-sm ${(status ?? '') === v ? 'btn-primary' : 'btn-secondary'}`}>{l}</Link>)}
      </nav>
      {rows.length ? (
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Order</th><th>Seller</th><th>Items</th><th>Total</th><th>Status</th><th>Payment</th></tr></thead>
          <tbody>{rows.map((o) => (
            <tr key={o.id}>
              <td><Link className="link font-semibold" href={`/account/orders/${o.id}`}>{o.public_ref}</Link><div className="text-sm text-muted">{formatDateTime(o.placed_at)}</div></td>
              <td>{o.name}</td><td className="max-w-xs text-sm">{o.items}</td><td><Price sen={o.total_sen} /></td>
              <td><StatusTag status={o.status} /></td><td><StatusTag status={o.pay_status} /></td>
            </tr>))}</tbody>
        </table></div>
      ) : <EmptyState title="No orders here" action={<Link href="/marketplace" className="btn btn-primary">Browse the marketplace</Link>} />}
    </>
  );
}
