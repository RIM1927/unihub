import { read } from '@/lib/db';
import { can } from '@/server/actor';
import { listCommissionRecords, listPolicies, scopeOf } from '@/server/admin-queries';
import { allCategories } from '@/server/catalog';
import { AdminShell, FilterBar, hrefWith, pageNum, pct, PlatformOnly, sp, staff, when, type SP } from '@/components/admin/kit';
import { ActionForm, SubmitButton } from '@/components/forms';
import { EmptyState, PageHeader, Pagination, Price } from '@/components/ui';
import { createPolicyAction } from '@/actions/admin';

export default async function Commission({ searchParams }: { searchParams: SP }) {
  const actor = await staff('/admin/commission');
  if (!can(actor, 'commission.manage', null)) return <AdminShell actor={actor} active="/admin/commission"><PageHeader title="Commission" /><PlatformOnly /></AdminShell>;
  const s = await searchParams;
  const values = { q: sp(s.q), synthetic: sp(s.synthetic) };
  const page = pageNum(s.page);
  const [data, cats] = await Promise.all([
    read({ userId: actor.id }, async (db) => ({
      policies: await listPolicies(db),
      records: await listCommissionRecords(db, scopeOf(actor, 'commission.manage'), { ...values, page }),
      unis: (await db.query(`select id, short_name from app.universities order by name`)).rows,
    })),
    allCategories(),
  ]);
  return (
    <AdminShell actor={actor} active="/admin/commission">
      <PageHeader eyebrow="Finance" title="Commission" actions={<a className="btn btn-secondary btn-sm" href="/admin/export/commission">Export CSV</a>}>
        Commission is recorded per completed, paid transaction using the policy in force when the order or booking was placed. Sellers owe it to UniHub; UniHub never deducts it from funds it does not hold.
      </PageHeader>

      <section aria-labelledby="pol" className="mb-12">
        <h2 id="pol" className="mb-3 text-xl">Policies</h2>
        {data.policies.length === 0 ? <EmptyState title="No commission policy exists.">No commission is recorded until one is created.</EmptyState> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Label</th><th>Rate</th><th>Scope</th><th>Effective from</th><th>Effective to</th><th>State</th></tr></thead>
              <tbody>{data.policies.map((p) => {
                const live = p.in_force as boolean;
                return (
                  <tr key={p.id}>
                    <td>{p.label}{p.is_synthetic && <div><span className="tag tag-danger mt-1">Development only</span></div>}</td>
                    <td className="font-semibold">{pct(p.rate_bps)}</td>
                    <td>{p.short_name ?? 'All universities'} · {p.category_name ?? 'All categories'}</td>
                    <td>{when(p.effective_from)}</td><td>{p.effective_to ? when(p.effective_to) : 'Open'}</td>
                    <td>{live ? <span className="tag tag-ok">In force</span> : <span className="tag tag-neutral">Inactive</span>}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        )}
        <p className="hint mt-2">Development-only (synthetic) policies are ignored by production builds.</p>
      </section>

      <section aria-labelledby="new-pol" className="mb-12 panel panel-pad">
        <h2 id="new-pol" className="mb-2 text-xl">New policy</h2>
        <p className="notice notice-danger mb-5">The commercial commission rate is pending founder approval. Creating a policy that is <strong>not</strong> marked as development-only is a commercial decision that applies to real sellers. Do not do this until the founders have approved the rate in writing.</p>
        <ActionForm action={createPolicyAction} className="grid gap-4 md:grid-cols-2">
          <div><label className="label" htmlFor="label">Label</label><input id="label" name="label" className="input" required placeholder="e.g. Pilot rate" /></div>
          <div><label className="label" htmlFor="rate">Rate (%)</label><input id="rate" name="rate" className="input" required inputMode="decimal" placeholder="5 or 2.5" /><p className="hint">Up to two decimals; stored as basis points. Maximum 50%.</p></div>
          <div><label className="label" htmlFor="effectiveFrom">Effective from (Malaysia time)</label><input id="effectiveFrom" name="effectiveFrom" type="datetime-local" className="input" /><p className="hint">Blank = now. The open policy at the same scope is closed at this time.</p></div>
          <div><label className="label" htmlFor="universityId">University (optional)</label>
            <select id="universityId" name="universityId" className="input"><option value="">All universities</option>{data.unis.map((u) => <option key={u.id} value={u.id}>{u.short_name}</option>)}</select></div>
          <div><label className="label" htmlFor="categoryId">Category (optional)</label>
            <select id="categoryId" name="categoryId" className="input"><option value="">All categories</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          <div className="flex items-end"><label className="flex items-center gap-2"><input type="checkbox" name="synthetic" defaultChecked className="check" /> Development/test policy (synthetic)</label></div>
          <div className="md:col-span-2"><SubmitButton>Create policy</SubmitButton></div>
        </ActionForm>
      </section>

      <section aria-labelledby="rec">
        <h2 id="rec" className="mb-3 text-xl">Commission records</h2>
        <FilterBar action="/admin/commission" values={values} fields={[
          { name: 'q', label: 'Business or reference' },
          { name: 'synthetic', label: 'Policy type', type: 'select', options: [['synthetic', 'Development (synthetic)'], ['commercial', 'Commercial']] },
        ]} />
        {data.records.rows.length === 0 ? <EmptyState title="No commission records." /> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Reference</th><th>Business</th><th>Gross</th><th>Refunded</th><th>Eligible</th><th>Rate</th><th>Commission</th><th>Adjustments</th><th>Seller net</th></tr></thead>
              <tbody>{data.records.rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.order_ref ?? r.booking_ref}<div className="text-[0.8125rem] text-muted">{when(r.created_at)}{r.is_synthetic_policy ? ' · dev policy' : ''}</div></td>
                  <td>{r.business_name}<div className="text-[0.8125rem] text-muted">{r.short_name}</div></td>
                  <td><Price sen={r.gross_sen} /></td><td><Price sen={r.refunded_sen} /></td><td><Price sen={r.eligible_sen} /></td><td>{pct(r.rate_bps)}</td>
                  <td className="font-semibold"><Price sen={r.commission_sen} /></td><td><Price sen={r.adjustments_sen} /></td><td><Price sen={r.seller_net_sen} /></td>
                </tr>))}</tbody>
            </table>
          </div>
        )}
        <Pagination page={page} hasMore={data.records.hasMore} makeHref={(p) => hrefWith('/admin/commission', values, p)} />
      </section>
    </AdminShell>
  );
}
