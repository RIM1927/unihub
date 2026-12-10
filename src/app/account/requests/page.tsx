import Link from 'next/link';
import { requireActor } from '@/lib/session';
import { read } from '@/lib/db';
import { formatDateTime } from '@/lib/time';
import { EmptyState, PageHeader, Price, StatusTag } from '@/components/ui';

export const metadata = { title: 'Requests & quotes' };

export default async function Requests() {
  const actor = await requireActor('/account/requests');
  const rows = await read({ userId: actor.id }, async (db) => (await db.query(
    `select sr.id, sr.public_ref, sr.status, sr.quote_sen, sr.created_at, l.title, b.name from app.service_requests sr join app.listings l on l.id=sr.listing_id join app.seller_businesses b on b.id=sr.business_id
      where sr.buyer_id=$1 order by sr.created_at desc`, [actor.id])).rows);
  return (
    <>
      <PageHeader eyebrow="Requests" title="Requests and quotes">For custom work: you describe it, the seller quotes, you decide.</PageHeader>
      {rows.length ? (
        <div className="table-wrap"><table className="table"><thead><tr><th>Request</th><th>Service</th><th>Quote</th><th>Status</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.id}><td><Link className="link font-semibold" href={`/account/requests/${r.id}`}>{r.public_ref}</Link><div className="text-sm text-muted">{formatDateTime(r.created_at)}</div></td><td>{r.title}<div className="text-sm text-muted">{r.name}</div></td><td>{r.quote_sen ? <Price sen={r.quote_sen} /> : '—'}</td><td><StatusTag status={r.status} /></td></tr>)}</tbody></table></div>
      ) : <EmptyState title="No requests yet">Find services marked “Request a quote” — custom cakes, deliveries, design work.</EmptyState>}
    </>
  );
}
