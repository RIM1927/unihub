import Link from 'next/link';
import { read } from '@/lib/db';
import { listDisputes, scopeOf } from '@/server/admin-queries';
import { AdminShell, FilterBar, hrefWith, pageNum, sp, staff, when, type SP } from '@/components/admin/kit';
import { EmptyState, PageHeader, Pagination, Price, StatusTag } from '@/components/ui';

export default async function Disputes({ searchParams }: { searchParams: SP }) {
  const actor = await staff('/admin/disputes');
  const s = await searchParams;
  const values = { status: sp(s.status) };
  const page = pageNum(s.page);
  const { rows, hasMore } = await read({ userId: actor.id }, (db) => listDisputes(db, scopeOf(actor, 'dispute.resolve'), { ...values, page }));
  return (
    <AdminShell actor={actor} active="/admin/disputes">
      <PageHeader eyebrow="Payments" title="Disputes">While a dispute is open, its payment is marked disputed. Resolution records the outcome; any refund is recorded, not executed — UniHub does not move money.</PageHeader>
      <FilterBar action="/admin/disputes" values={values} fields={[
        { name: 'status', label: 'Status', type: 'select', options: [['open', 'Open'], ['resolved_buyer', 'Resolved for buyer'], ['resolved_seller', 'Resolved for seller'], ['closed', 'Closed']] },
      ]} />
      {rows.length === 0 ? <EmptyState title="No disputes." /> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Dispute</th><th>Transaction</th><th>Opened by</th><th>Amount</th><th>Payment</th><th>Status</th></tr></thead>
            <tbody>{rows.map((d) => (
              <tr key={d.id}>
                <td><Link className="link font-semibold" href={`/admin/disputes/${d.id}`}>{d.public_ref}</Link><div className="text-[0.8125rem] text-muted">{d.short_name} · {when(d.created_at)}</div>
                  <div className="max-w-xs truncate text-[0.8125rem]">{d.reason}</div></td>
                <td>{d.order_ref ?? d.booking_ref}</td><td>{d.opened_by_email}</td><td><Price sen={d.amount_sen} /></td>
                <td>{d.payment_status && <StatusTag status={d.payment_status} />}</td><td><StatusTag status={d.status} /></td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
      <Pagination page={page} hasMore={hasMore} makeHref={(p) => hrefWith('/admin/disputes', values, p)} />
    </AdminShell>
  );
}
