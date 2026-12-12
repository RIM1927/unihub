import { read } from '@/lib/db';
import { listAudit, scopeOf } from '@/server/admin-queries';
import { AdminShell, FilterBar, hrefWith, pageNum, sp, staff, when, type SP } from '@/components/admin/kit';
import { EmptyState, PageHeader, Pagination } from '@/components/ui';

export default async function Audit({ searchParams }: { searchParams: SP }) {
  const actor = await staff('/admin/audit');
  const s = await searchParams;
  const values = { action: sp(s.action), entity: sp(s.entity), actor: sp(s.actor), from: sp(s.from), to: sp(s.to) };
  const page = pageNum(s.page);
  const scope = scopeOf(actor, 'audit.read');
  const { rows, hasMore } = await read({ userId: actor.id }, (db) => listAudit(db, scope, { ...values, page }));
  return (
    <AdminShell actor={actor} active="/admin/audit">
      <PageHeader eyebrow="Accountability" title="Audit log" actions={<a className="btn btn-secondary btn-sm" href="/admin/export/audit">Export CSV</a>}>
        Append-only record of sensitive actions.{scope ? ' Campus moderators see entries for their universities only.' : ''}
      </PageHeader>
      <FilterBar action="/admin/audit" values={values} fields={[
        { name: 'action', label: 'Action starts with' },
        { name: 'entity', label: 'Entity type', type: 'select', options: ['order', 'booking', 'payment', 'settlement', 'commission_policy', 'verification_request', 'business', 'listing', 'review', 'report', 'dispute', 'user', 'university', 'category', 'founder_profile', 'hackathon_entry', 'setting', 'refund_request'].map((x) => [x, x.replace(/_/g, ' ')]) },
        { name: 'actor', label: 'Actor email' },
        { name: 'from', label: 'From', type: 'date' }, { name: 'to', label: 'To', type: 'date' },
      ]} />
      {rows.length === 0 ? <EmptyState title="No audit entries match." /> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Entity</th><th>University</th><th>Details</th></tr></thead>
            <tbody>{rows.map((a) => (
              <tr key={a.id}>
                <td className="whitespace-nowrap">{when(a.created_at)}</td><td>{a.actor_email ?? 'system'}</td><td className="font-semibold">{a.action}</td>
                <td className="text-sm">{a.entity_type}<div className="max-w-[10rem] truncate text-[0.75rem] text-muted">{a.entity_id}</div></td><td>{a.short_name ?? '—'}</td>
                <td>{a.details ? <details><summary className="cursor-pointer text-sm text-navy">View</summary><pre className="mt-2 max-w-md overflow-x-auto whitespace-pre-wrap bg-steel-sunk p-2 text-[0.75rem]">{JSON.stringify(a.details, null, 2)}</pre></details> : '—'}</td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
      <Pagination page={page} hasMore={hasMore} makeHref={(p) => hrefWith('/admin/audit', values, p)} />
    </AdminShell>
  );
}
