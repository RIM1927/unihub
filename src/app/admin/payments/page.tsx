import Link from 'next/link';
import { read } from '@/lib/db';
import { listPayments, scopeOf } from '@/server/admin-queries';
import { AdminShell, FilterBar, hrefWith, pageNum, sp, staff, when, type SP } from '@/components/admin/kit';
import { EmptyState, PageHeader, Pagination, Price, StatusTag } from '@/components/ui';

export default async function Payments({ searchParams }: { searchParams: SP }) {
  const actor = await staff('/admin/payments');
  const s = await searchParams;
  const values = { q: sp(s.q), status: sp(s.status), method: sp(s.method) };
  const page = pageNum(s.page);
  const { rows, hasMore } = await read({ userId: actor.id }, (db) => listPayments(db, scopeOf(actor, 'payment.review'), { ...values, page }));
  return (
    <AdminShell actor={actor} active="/admin/payments">
      <PageHeader eyebrow="Payments" title="Payment records" actions={<a className="btn btn-secondary btn-sm" href="/admin/export/payments">Export CSV</a>}>
        Cash and DuitNow QR payments go directly to sellers. These records show what sellers confirmed; UniHub never held the funds.
      </PageHeader>
      <FilterBar action="/admin/payments" values={values} fields={[
        { name: 'q', label: 'Reference, receipt, buyer or business' },
        { name: 'status', label: 'Status', type: 'select', options: [['pending', 'Pending'], ['confirmed', 'Confirmed'], ['failed', 'Failed'], ['disputed', 'Disputed'], ['refunded', 'Refunded']] },
        { name: 'method', label: 'Method', type: 'select', options: [['cash', 'Cash'], ['duitnow_qr_direct', 'DuitNow QR']] },
      ]} />
      {rows.length === 0 ? <EmptyState title="No payments match." /> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>For</th><th>Created</th><th>Business</th><th>Buyer</th><th>Method</th><th>Amount</th><th>Refunded</th><th>Evidence</th><th>Status</th></tr></thead>
            <tbody>{rows.map((p) => (
              <tr key={p.id}>
                <td><Link className="link font-semibold" href={`/admin/payments/${p.id}`}>{p.order_ref ?? p.booking_ref}</Link><div className="text-[0.8125rem] text-muted">{p.short_name}{p.receipt_no ? ` · ${p.receipt_no}` : ''}</div></td>
                <td className="whitespace-nowrap">{when(p.created_at)}</td><td>{p.business_name}</td><td>{p.buyer_email}</td>
                <td>{p.method === 'cash' ? 'Cash' : 'DuitNow QR'}</td><td><Price sen={p.amount_sen} /></td><td><Price sen={p.refunded_sen} /></td>
                <td>{p.evidence_count}</td><td><StatusTag status={p.status} /></td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
      <Pagination page={page} hasMore={hasMore} makeHref={(p) => hrefWith('/admin/payments', values, p)} />
    </AdminShell>
  );
}
