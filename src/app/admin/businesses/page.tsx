import Link from 'next/link';
import { read } from '@/lib/db';
import { listBusinesses, scopeOf } from '@/server/admin-queries';
import { onboardingChecklist } from '@/server/businesses';
import { AdminShell, FilterBar, hrefWith, pageNum, sp, staff, when, type SP } from '@/components/admin/kit';
import { ActionForm } from '@/components/forms';
import { DemoTag, EmptyState, PageHeader, Pagination, StatusTag } from '@/components/ui';
import { reviewBusinessAction } from '@/actions/admin';

export default async function Businesses({ searchParams }: { searchParams: SP }) {
  const actor = await staff('/admin/businesses');
  const s = await searchParams;
  const values = { status: sp(s.status), q: sp(s.q) };
  const page = pageNum(s.page);
  const scope = scopeOf(actor, 'business.review');
  const data = await read({ userId: actor.id }, async (db) => {
    const list = await listBusinesses(db, scope, { ...values, page });
    const checklists = Object.fromEntries(await Promise.all(list.rows.filter((b) => b.status === 'submitted').map(async (b) => [b.id, await onboardingChecklist(db, b.id)] as const)));
    return { ...list, checklists };
  });
  return (
    <AdminShell actor={actor} active="/admin/businesses">
      <PageHeader eyebrow="Trust" title="Seller businesses">
        Approve businesses before their listings go live. “Verified business” is a separate badge from a seller’s verified student status; grant it only after checking the business is genuine.
      </PageHeader>
      <FilterBar action="/admin/businesses" values={values} fields={[
        { name: 'q', label: 'Business or owner email' },
        { name: 'status', label: 'Status', type: 'select', options: [['submitted', 'Submitted'], ['approved', 'Approved'], ['draft', 'Draft'], ['rejected', 'Rejected'], ['suspended', 'Suspended']] },
      ]} />
      {data.rows.length === 0 ? <EmptyState title="No businesses match." /> : (
        <ul className="space-y-3">
          {data.rows.map((b) => {
            const cl = data.checklists[b.id];
            return (
              <li key={b.id} className="panel panel-pad">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">
                      {b.status === 'approved' ? <Link className="link" href={`/campus/${b.uni_slug}/${b.slug}`}>{b.name}</Link> : b.name}
                      {b.verified_business && <span className="tag tag-solid ml-2">Verified business</span>}
                      {b.is_synthetic && <span className="ml-2"><DemoTag /></span>}
                    </p>
                    <p className="text-sm text-muted">{b.short_name} · owner {b.owner_email} · {b.listings} listing(s) · created {when(b.created_at)}</p>
                    {b.status_reason && <p className="mt-1 text-sm">Reason on record: {b.status_reason}</p>}
                  </div>
                  <StatusTag status={b.status} />
                </div>
                {cl && (
                  <ul className="mt-3 grid gap-1 text-sm md:grid-cols-2">
                    {cl.items.map((i: { key: string; label: string; done: boolean }) => <li key={i.key}>{i.done ? '✓' : '✕'} {i.label}</li>)}
                  </ul>
                )}
                {['submitted', 'approved', 'suspended'].includes(b.status) && (
                  <ActionForm action={reviewBusinessAction} className="mt-4 grid gap-3 border-t border-line pt-4 md:grid-cols-[1fr_auto] md:items-end">
                    <input type="hidden" name="id" value={b.id} />
                    <div className="space-y-2">
                      <label className="label !text-sm" htmlFor={`r-${b.id}`}>Reason (required to reject or suspend)</label>
                      <input id={`r-${b.id}`} name="reason" className="input" />
                      {b.status === 'submitted' && (
                        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="verified" className="check" /> Also grant the “Verified business” badge</label>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {b.status === 'submitted' && <>
                        <button name="decision" value="approved" className="btn btn-primary">Approve</button>
                        <button name="decision" value="rejected" className="btn btn-danger">Reject</button>
                      </>}
                      {b.status === 'approved' && <button name="decision" value="suspended" className="btn btn-danger">Suspend</button>}
                      {b.status === 'suspended' && <button name="decision" value="reinstated" className="btn btn-secondary">Reinstate</button>}
                    </div>
                  </ActionForm>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Pagination page={page} hasMore={data.hasMore} makeHref={(p) => hrefWith('/admin/businesses', values, p)} />
    </AdminShell>
  );
}
