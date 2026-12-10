import Link from 'next/link';
import { studio } from '@/components/studio/context';
import { read } from '@/lib/db';
import { requestsOf } from '@/server/studio-queries';
import { EmptyState, PageHeader, Price, StatusTag } from '@/components/ui';
import { NoBusiness } from '@/components/studio/parts';
import { formatDate, formatDateTime } from '@/lib/time';

export const metadata = { title: 'Requests' };

export default async function RequestsPage() {
  const { actor, biz } = await studio('/studio/requests');
  if (!biz) return <NoBusiness />;
  const rows = await read({ userId: actor.id }, (db) => requestsOf(db, biz.id));
  return (
    <div>
      <PageHeader eyebrow="Custom work" title="Requests">Buyers describe what they need; you send a quote; an accepted quote becomes an order.</PageHeader>
      {rows.length === 0 ? <EmptyState title="No requests yet">Create a “Request & quote” listing to receive custom requests.</EmptyState> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Request</th><th>Buyer</th><th>Received</th><th>Needed by</th><th>Status</th><th className="text-right">Quote</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><Link className="link font-semibold" href={`/studio/requests/${r.id}`}>{r.public_ref}</Link><div className="text-sm text-muted">{r.title}</div></td>
                  <td>{r.buyer}</td>
                  <td className="whitespace-nowrap">{formatDateTime(r.created_at)}</td>
                  <td>{r.needed_by ? formatDate(r.needed_by) : '—'}</td>
                  <td><StatusTag status={r.status} /></td>
                  <td className="text-right">{r.quote_sen ? <Price sen={r.quote_sen} /> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
