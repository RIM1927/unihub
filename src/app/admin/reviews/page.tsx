import { read } from '@/lib/db';
import { listReviews, scopeOf } from '@/server/admin-queries';
import { AdminShell, FilterBar, hrefWith, pageNum, sp, staff, when, type SP } from '@/components/admin/kit';
import { ActionForm } from '@/components/forms';
import { DemoTag, EmptyState, PageHeader, Pagination } from '@/components/ui';
import { moderateReviewAction } from '@/actions/admin';

export default async function Reviews({ searchParams }: { searchParams: SP }) {
  const actor = await staff('/admin/reviews');
  const s = await searchParams;
  const values = { hidden: sp(s.hidden), q: sp(s.q) };
  const page = pageNum(s.page);
  const { rows, hasMore } = await read({ userId: actor.id }, (db) => listReviews(db, scopeOf(actor, 'review.moderate'), { ...values, page }));
  return (
    <AdminShell actor={actor} active="/admin/reviews">
      <PageHeader eyebrow="Moderation" title="Reviews">Reviews come only from completed transactions. Hide abusive or off-topic reviews with a reason; never edit their text.</PageHeader>
      <FilterBar action="/admin/reviews" values={values} fields={[
        { name: 'q', label: 'Text or business' },
        { name: 'hidden', label: 'Visibility', type: 'select', options: [['visible', 'Visible'], ['hidden', 'Hidden']] },
      ]} />
      {rows.length === 0 ? <EmptyState title="No reviews match." /> : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id} className={`panel panel-pad ${r.is_hidden ? 'opacity-75' : ''}`}>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <strong aria-label={`${r.rating} out of 5`}>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</strong>
                <span>{r.display_name}</span><span className="text-muted">on {r.business_name}{r.listing_title ? ` · ${r.listing_title}` : ''} · {r.short_name} · {when(r.created_at)}</span>
                {r.is_synthetic && <DemoTag />}
                {r.is_hidden && <span className="tag tag-danger">Hidden</span>}
              </div>
              <p className="mt-2">{r.body ?? <span className="text-muted">No written review.</span>}</p>
              {r.hidden_reason && <p className="mt-1 text-sm text-muted">Hidden because: {r.hidden_reason}</p>}
              <ActionForm action={moderateReviewAction} className="mt-3 flex flex-wrap items-start gap-2 border-t border-line pt-3">
                <input type="hidden" name="id" value={r.id} />
                {r.is_hidden ? <button name="act" value="restore" className="btn btn-secondary btn-sm">Restore</button> : (<>
                  <label htmlFor={`rr-${r.id}`} className="sr-only">Reason</label>
                  <input id={`rr-${r.id}`} name="reason" className="input !min-h-9 max-w-sm" placeholder="Reason for hiding" />
                  <button name="act" value="hide" className="btn btn-danger btn-sm">Hide</button>
                </>)}
              </ActionForm>
            </li>
          ))}
        </ul>
      )}
      <Pagination page={page} hasMore={hasMore} makeHref={(p) => hrefWith('/admin/reviews', values, p)} />
    </AdminShell>
  );
}
