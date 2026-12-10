import Link from 'next/link';
import { read } from '@/lib/db';
import { listListings, scopeOf } from '@/server/admin-queries';
import { AdminShell, FilterBar, hrefWith, pageNum, sp, staff, when, type SP } from '@/components/admin/kit';
import { ActionForm } from '@/components/forms';
import { DemoTag, EmptyState, PageHeader, Pagination, StatusTag } from '@/components/ui';
import { moderateListingAction } from '@/actions/admin';

const TYPES: Record<string, string> = { product: 'Product', service_appointment: 'Appointment', service_request: 'Request' };

export default async function Listings({ searchParams }: { searchParams: SP }) {
  const actor = await staff('/admin/listings');
  const s = await searchParams;
  const values = { status: sp(s.status), q: sp(s.q) };
  const page = pageNum(s.page);
  const { rows, hasMore } = await read({ userId: actor.id }, (db) => listListings(db, scopeOf(actor, 'listing.moderate'), { ...values, page }));
  return (
    <AdminShell actor={actor} active="/admin/listings">
      <PageHeader eyebrow="Moderation" title="Listings">Remove listings that break the community guidelines. Sellers can see the reason. Restored listings return as paused.</PageHeader>
      <FilterBar action="/admin/listings" values={values} fields={[
        { name: 'q', label: 'Title or business' },
        { name: 'status', label: 'Status', type: 'select', options: [['active', 'Active'], ['paused', 'Paused'], ['draft', 'Draft'], ['removed', 'Removed']] },
      ]} />
      {rows.length === 0 ? <EmptyState title="No listings match." /> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Listing</th><th>Business</th><th>Type</th><th>University</th><th>Status</th><th>Moderate</th></tr></thead>
            <tbody>
              {rows.map((l) => (
                <tr key={l.id}>
                  <td>
                    {l.status === 'active' ? <Link className="link" href={`/campus/${l.uni_slug}/${l.biz_slug}/${l.slug}`}>{l.title}</Link> : l.title}
                    {l.is_synthetic && <span className="ml-2"><DemoTag /></span>}
                    <div className="text-[0.8125rem] text-muted">Created {when(l.created_at)}</div>
                    {l.removed_reason && <div className="text-[0.8125rem]">Removed: {l.removed_reason}</div>}
                  </td>
                  <td>{l.business_name}</td><td>{TYPES[l.type]}</td><td>{l.short_name}</td><td><StatusTag status={l.status} /></td>
                  <td className="min-w-[16rem]">
                    <ActionForm action={moderateListingAction} className="flex flex-wrap items-start gap-2">
                      <input type="hidden" name="id" value={l.id} />
                      {l.status === 'removed' ? (
                        <button name="act" value="restore" className="btn btn-secondary btn-sm">Restore</button>
                      ) : (<>
                        <label htmlFor={`lr-${l.id}`} className="sr-only">Removal reason</label>
                        <input id={`lr-${l.id}`} name="reason" className="input !min-h-9 flex-1" placeholder="Reason" />
                        <button name="act" value="remove" className="btn btn-danger btn-sm">Remove</button>
                      </>)}
                    </ActionForm>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={page} hasMore={hasMore} makeHref={(p) => hrefWith('/admin/listings', values, p)} />
    </AdminShell>
  );
}
