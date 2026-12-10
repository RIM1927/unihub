import { read } from '@/lib/db';
import { reconcile } from '@/server/commission';
import { AdminShell, staff } from '@/components/admin/kit';
import { EmptyState, PageHeader, Price } from '@/components/ui';

export default async function Reconciliation() {
  const actor = await staff('/admin/reconciliation');
  const rows = await read({ userId: actor.id }, (db) => reconcile(db, actor));
  const problems = rows.filter((r) => r.issues.length > 0);
  return (
    <AdminShell actor={actor} active="/admin/reconciliation">
      <PageHeader eyebrow="Finance" title="Reconciliation" actions={<a className="btn btn-secondary btn-sm" href="/admin/export/reconciliation">Export CSV</a>}>
        Independent sums of commission, adjustments, confirmed settlements and allocations per business. Any listed issue means the ledger needs investigation.
      </PageHeader>
      {rows.length === 0 ? <EmptyState title="Nothing to reconcile in your scope." /> : (<>
        <p className={`notice mb-6 ${problems.length ? 'notice-danger' : 'notice-ok'}`} role="status">
          {problems.length ? `${problems.length} business(es) have discrepancies.` : `All ${rows.length} businesses reconcile.`}
        </p>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Business</th><th>Commission</th><th>Adjustments</th><th>Settled</th><th>Allocated</th><th>Outstanding</th><th>Issues</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id} className={r.issues.length ? 'bg-[#fbeceb]' : ''}>
                <td>{r.name}</td><td><Price sen={r.commission} /></td><td><Price sen={r.adjustments} /></td><td><Price sen={r.settled} /></td>
                <td><Price sen={r.allocated} /></td><td className="font-semibold"><Price sen={r.outstanding} /></td>
                <td>{r.issues.length ? <ul className="list-disc pl-4 text-sm text-danger">{r.issues.map((i: string) => <li key={i}>{i}</li>)}</ul> : <span className="tag tag-ok">✓ OK</span>}</td>
              </tr>))}</tbody>
          </table>
        </div>
      </>)}
    </AdminShell>
  );
}
