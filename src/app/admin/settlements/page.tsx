import { read } from '@/lib/db';
import { listSettlements, scopeOf } from '@/server/admin-queries';
import { AdminShell, FilterBar, hrefWith, pageNum, sp, staff, when, type SP } from '@/components/admin/kit';
import { ActionForm } from '@/components/forms';
import { EmptyState, PageHeader, Pagination, Price, StatusTag } from '@/components/ui';
import { reviewSettlementAction } from '@/actions/admin';

export default async function Settlements({ searchParams }: { searchParams: SP }) {
  const actor = await staff('/admin/settlements');
  const s = await searchParams;
  const values = { status: sp(s.status) };
  const page = pageNum(s.page);
  const { rows, hasMore } = await read({ userId: actor.id }, (db) => listSettlements(db, scopeOf(actor, 'settlement.review'), { ...values, page }));
  return (
    <AdminShell actor={actor} active="/admin/settlements">
      <PageHeader eyebrow="Finance" title="Commission settlements">
        Sellers pay their outstanding commission to UniHub and submit a reference. Confirm only after the money appears in UniHub’s own account; confirmation allocates it to the oldest unpaid commission first.
      </PageHeader>
      <FilterBar action="/admin/settlements" values={values} fields={[
        { name: 'status', label: 'Status', type: 'select', options: [['submitted', 'Submitted'], ['confirmed', 'Confirmed'], ['rejected', 'Rejected']] },
      ]} />
      {rows.length === 0 ? <EmptyState title="No settlements." /> : (
        <ul className="space-y-3">
          {rows.map((st) => (
            <li key={st.id} className="panel panel-pad">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{st.public_ref} · <Price sen={st.amount_sen} /></p>
                  <p className="text-sm text-muted">{st.business_name} · {st.short_name} · submitted by {st.submitted_by_email} on {when(st.created_at)}</p>
                  <p className="mt-1 text-sm">Reference: <strong>{st.reference_text}</strong>
                    {st.evidence_media_id && <> · <a className="link" href={`/media/${st.evidence_media_id}`} target="_blank" rel="noopener">Evidence</a></>}</p>
                  <p className="text-sm">Business outstanding now: <Price sen={st.outstanding_sen} /></p>
                  {st.review_note && <p className="mt-1 text-sm">Note: {st.review_note} {st.reviewed_by_email && `— ${st.reviewed_by_email}`}</p>}
                </div>
                <StatusTag status={st.status} />
              </div>
              {st.status === 'submitted' && (
                <ActionForm action={reviewSettlementAction} className="mt-3 flex flex-wrap items-start gap-2 border-t border-line pt-3">
                  <input type="hidden" name="id" value={st.id} />
                  <label htmlFor={`sn-${st.id}`} className="sr-only">Note</label>
                  <input id={`sn-${st.id}`} name="note" className="input !min-h-9 max-w-md flex-1" placeholder="Note (required to reject)" />
                  <button name="decision" value="confirmed" className="btn btn-primary btn-sm">Confirm received</button>
                  <button name="decision" value="rejected" className="btn btn-danger btn-sm">Reject</button>
                </ActionForm>
              )}
            </li>
          ))}
        </ul>
      )}
      <Pagination page={page} hasMore={hasMore} makeHref={(p) => hrefWith('/admin/settlements', values, p)} />
    </AdminShell>
  );
}
