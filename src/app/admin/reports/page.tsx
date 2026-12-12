import Link from 'next/link';
import { read } from '@/lib/db';
import { listReports, scopeOf } from '@/server/admin-queries';
import { REPORT_REASONS } from '@/server/reports';
import { AdminShell, FilterBar, hrefWith, pageNum, sp, staff, when, type SP } from '@/components/admin/kit';
import { ActionForm } from '@/components/forms';
import { EmptyState, PageHeader, Pagination, StatusTag } from '@/components/ui';
import { handleReportAction } from '@/actions/admin';

const MODERATE: Record<string, string> = { listing: '/admin/listings', review: '/admin/reviews', business: '/admin/businesses', user: '/admin/users' };

export default async function Reports({ searchParams }: { searchParams: SP }) {
  const actor = await staff('/admin/reports');
  const s = await searchParams;
  const values = { status: sp(s.status) || 'open' };
  const page = pageNum(s.page);
  const { rows, hasMore } = await read({ userId: actor.id }, (db) => listReports(db, scopeOf(actor, 'report.handle'), { status: values.status === 'all' ? '' : values.status, page }));
  return (
    <AdminShell actor={actor} active="/admin/reports">
      <PageHeader eyebrow="Moderation" title="Reports">Act on the reported item first (remove, hide, suspend), then record the outcome here.</PageHeader>
      <FilterBar action="/admin/reports" values={values} fields={[
        { name: 'status', label: 'Status', type: 'select', options: [['open', 'Open'], ['actioned', 'Actioned'], ['dismissed', 'Dismissed'], ['all', 'Any status']] },
      ]} />
      {rows.length === 0 ? <EmptyState title="No reports here.">The queue is clear.</EmptyState> : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id} className="panel panel-pad">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{REPORT_REASONS[r.reason as keyof typeof REPORT_REASONS] ?? r.reason} <span className="font-normal text-muted">· {r.target_type}</span></p>
                  <p className="text-sm">{r.target_link ? <Link className="link" href={r.target_link}>{r.target_summary ?? 'View item'}</Link> : (r.target_summary ?? 'Item no longer exists')}</p>
                  <p className="text-sm text-muted">Reported by {r.reporter_email} · {r.short_name ?? 'platform-wide'} · {when(r.created_at)}</p>
                  {r.note && <p className="mt-1 text-sm">“{r.note}”</p>}
                  {r.resolution_note && <p className="mt-1 text-sm">Resolution: {r.resolution_note}</p>}
                </div>
                <div className="flex flex-col items-end gap-2">
                  <StatusTag status={r.status} />
                  {MODERATE[r.target_type] && <Link href={MODERATE[r.target_type]} className="link text-sm">Go to moderation</Link>}
                </div>
              </div>
              {r.status === 'open' && (
                <ActionForm action={handleReportAction} className="mt-3 flex flex-wrap items-start gap-2 border-t border-line pt-3">
                  <input type="hidden" name="id" value={r.id} />
                  <label htmlFor={`n-${r.id}`} className="sr-only">Resolution note</label>
                  <input id={`n-${r.id}`} name="note" className="input !min-h-9 max-w-md flex-1" placeholder="Resolution note (required)" />
                  <button name="status" value="actioned" className="btn btn-primary btn-sm">Mark actioned</button>
                  <button name="status" value="dismissed" className="btn btn-secondary btn-sm">Dismiss</button>
                </ActionForm>
              )}
            </li>
          ))}
        </ul>
      )}
      <Pagination page={page} hasMore={hasMore} makeHref={(p) => hrefWith('/admin/reports', values, p)} />
    </AdminShell>
  );
}
