import { studio } from '@/components/studio/context';
import { read } from '@/lib/db';
import { reviewsOf } from '@/server/studio-queries';
import { DemoTag, EmptyState, PageHeader } from '@/components/ui';
import { ActionForm, SubmitButton } from '@/components/forms';
import { NoBusiness } from '@/components/studio/parts';
import { formatDate } from '@/lib/time';
import { replyReviewAction } from '@/actions/studio';

export const metadata = { title: 'Reviews' };

export default async function ReviewsPage() {
  const { actor, biz } = await studio('/studio/reviews');
  if (!biz) return <NoBusiness />;
  const rows = await read({ userId: actor.id }, (db) => reviewsOf(db, biz.id));
  const visible = rows.filter((r) => !r.is_hidden);
  const avg = visible.length ? (visible.reduce((a, r) => a + r.rating, 0) / visible.length).toFixed(1) : null;
  return (
    <div>
      <PageHeader eyebrow="Trust" title="Reviews">{avg ? `Average ${avg} from ${visible.length} review${visible.length === 1 ? '' : 's'}. ` : ''}Only buyers with a completed order or appointment can review you. You may reply once to each review.</PageHeader>
      {rows.length === 0 ? <EmptyState title="No reviews yet">Reviews appear after buyers complete a transaction.</EmptyState> : (
        <ul className="space-y-5">
          {rows.map((r) => (
            <li key={r.id} className="panel panel-pad">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-display text-lg text-navy" aria-label={`${r.rating} out of 5`}>{'★'.repeat(r.rating)}<span className="text-line-strong">{'★'.repeat(5 - r.rating)}</span></span>
                <span className="text-sm text-muted">{r.display_name} · {formatDate(r.created_at)}{r.listing_title ? ` · ${r.listing_title}` : ''}</span>
                {r.is_synthetic && <DemoTag />}
                {r.is_hidden && <span className="tag tag-danger">Hidden by moderator</span>}
              </div>
              {r.body && <p className="mt-2">{r.body}</p>}
              {r.seller_reply ? (
                <p className="mt-3 border-l-2 border-navy pl-3 text-sm"><span className="font-semibold">Your reply:</span> {r.seller_reply}</p>
              ) : (
                <ActionForm action={replyReviewAction} className="mt-3 space-y-2">
                  <input type="hidden" name="reviewId" value={r.id} />
                  <label className="label" htmlFor={`rp-${r.id}`}>Reply publicly</label>
                  <textarea id={`rp-${r.id}`} name="reply" className="input !min-h-20" maxLength={1000} required />
                  <SubmitButton className="btn btn-secondary btn-sm">Post reply</SubmitButton>
                </ActionForm>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
