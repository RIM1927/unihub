import { read } from '@/lib/db';
import { can } from '@/server/actor';
import { listVerifications, scopeOf } from '@/server/admin-queries';
import { AdminShell, FilterBar, hrefWith, pageNum, sp, staff, when, type SP } from '@/components/admin/kit';
import { ActionForm, SubmitButton } from '@/components/forms';
import { EmptyState, PageHeader, Pagination, StatusTag } from '@/components/ui';
import { purgeDocumentsAction, reviewVerificationAction } from '@/actions/admin';

export default async function Verifications({ searchParams }: { searchParams: SP }) {
  const actor = await staff('/admin/verifications');
  const s = await searchParams;
  const values = { status: sp(s.status), q: sp(s.q) };
  const page = pageNum(s.page);
  const scope = scopeOf(actor, 'verification.review');
  const { rows, hasMore } = await read({ userId: actor.id }, (db) => listVerifications(db, scope, { ...values, page }));
  return (
    <AdminShell actor={actor} active="/admin/verifications">
      <PageHeader eyebrow="Trust" title="Student verification">
        Document requests need a human decision. Institutional-email requests approve themselves when the code is correct and appear here for the record.
      </PageHeader>
      <FilterBar action="/admin/verifications" values={values} fields={[
        { name: 'q', label: 'Student email or name' },
        { name: 'status', label: 'Status', type: 'select', options: [['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['expired', 'Expired']] },
      ]} />
      {rows.length === 0 ? <EmptyState title="No verification requests match.">Nothing waiting for review.</EmptyState> : (
        <ul className="space-y-3">
          {rows.map((v) => (
            <li key={v.id} className="panel panel-pad">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{v.display_name} <span className="font-normal text-muted">· {v.email}</span></p>
                  <p className="text-sm text-muted">{v.short_name} · {v.method === 'document' ? 'Document review' : 'Institutional email'} · submitted {when(v.created_at)}</p>
                </div>
                <StatusTag status={v.status} />
              </div>
              <div className="mt-3 text-sm">
                {v.method === 'institutional_email' && <p>Institutional address: <strong>{v.institutional_email}</strong></p>}
                {v.method === 'document' && (v.document_media_id
                  ? <p><a className="link" href={`/media/${v.document_media_id}`} target="_blank" rel="noopener">Open submitted document</a> <span className="text-muted">— opens securely; access is logged and limited to reviewers for this university.</span></p>
                  : <p className="text-muted">{v.document_deleted_at ? `Document deleted under the retention policy on ${when(v.document_deleted_at)}.` : 'No document file attached.'}</p>)}
                {v.decision_reason && <p className="mt-1">Reason: {v.decision_reason}</p>}
                {v.reviewed_at && v.status !== 'pending' && <p className="text-muted">Decided {when(v.reviewed_at)}{v.reviewer_email ? ` by ${v.reviewer_email}` : ''}</p>}
              </div>
              {v.status === 'pending' && v.method === 'document' && (
                <ActionForm action={reviewVerificationAction} className="mt-4 grid gap-3 border-t border-line pt-4 md:grid-cols-[1fr_auto_auto] md:items-end">
                  <input type="hidden" name="id" value={v.id} />
                  <div>
                    <label className="label !text-sm" htmlFor={`r-${v.id}`}>Reason (required to reject)</label>
                    <input id={`r-${v.id}`} name="reason" className="input" placeholder="e.g. Document is blurry; name not readable" />
                  </div>
                  <button type="submit" name="decision" value="approved" className="btn btn-primary">Approve</button>
                  <button type="submit" name="decision" value="rejected" className="btn btn-danger">Reject</button>
                </ActionForm>
              )}
            </li>
          ))}
        </ul>
      )}
      <Pagination page={page} hasMore={hasMore} makeHref={(p) => hrefWith('/admin/verifications', values, p)} />
      {can(actor, 'verification.review', null) && (
        <section className="mt-12 border-t-2 border-navy pt-5" aria-labelledby="retention">
          <h2 id="retention" className="text-xl">Retention</h2>
          <p className="mb-3 mt-1 max-w-2xl text-sm text-muted">Deletes verification document files (and their media records) decided more than 30 days ago. The decision record stays. The 30-day period is a proposal pending legal review.</p>
          <ActionForm action={purgeDocumentsAction} className="space-y-3"><SubmitButton className="btn btn-secondary btn-sm">Run retention cleanup</SubmitButton></ActionForm>
        </section>
      )}
    </AdminShell>
  );
}
