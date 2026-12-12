import Link from 'next/link';
import { requireActor } from '@/lib/session';
import { read } from '@/lib/db';
import { formatDateTime } from '@/lib/time';
import { EmptyState, PageHeader, Price, StatusTag } from '@/components/ui';

export const metadata = { title: 'Payment history' };

export default async function Payments() {
  const actor = await requireActor('/account/payments');
  const rows = await read({ userId: actor.id }, async (db) => (await db.query(
    `select p.*, b.name, o.public_ref as oref, k.public_ref as kref from app.payments p join app.seller_businesses b on b.id=p.business_id
       left join app.orders o on o.id=p.order_id left join app.bookings k on k.id=p.booking_id where p.buyer_id=$1 order by p.created_at desc limit 200`, [actor.id])).rows);
  return (
    <>
      <PageHeader eyebrow="Payments" title="Payment history">Payments go directly to sellers. A payment shows “confirmed” only after the seller confirms they received it; the receipt number is UniHub’s record of that confirmation.</PageHeader>
      {rows.length ? (
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Date</th><th>For</th><th>Seller</th><th>Method</th><th>Amount</th><th>Refunded</th><th>Status</th><th>Receipt</th></tr></thead>
          <tbody>{rows.map((p) => (
            <tr key={p.id}>
              <td className="whitespace-nowrap">{formatDateTime(p.created_at)}</td>
              <td>{p.order_id ? <Link className="link" href={`/account/orders/${p.order_id}`}>{p.oref}</Link> : <Link className="link" href={`/account/bookings/${p.booking_id}`}>{p.kref}</Link>}</td>
              <td>{p.name}</td><td>{p.method === 'cash' ? 'Cash' : 'DuitNow QR'}</td>
              <td><Price sen={p.amount_sen} /></td><td>{p.refunded_sen ? <Price sen={p.refunded_sen} /> : '—'}</td>
              <td><StatusTag status={p.status} /></td><td className="text-sm">{p.receipt_no ?? '—'}</td>
            </tr>))}</tbody>
        </table></div>
      ) : <EmptyState title="No payments yet" />}
    </>
  );
}
