import { requireActor } from '@/lib/session';
import { q } from '@/lib/db';
import { formatDateTime } from '@/lib/time';
import { PageHeader, StatusTag } from '@/components/ui';
import { ActionForm, SubmitButton } from '@/components/forms';
import { supportAction } from '@/actions/buyer';

export const metadata = { title: 'Support' };

export default async function Support() {
  const actor = await requireActor('/account/support');
  const rows = (await q(`select id, topic, body, status, created_at from app.support_requests where user_id=$1 order by created_at desc`, [actor.id])).rows;
  return (
    <>
      <PageHeader eyebrow="Support" title="Get help">For a problem with a specific order or appointment, open a dispute from that page so the moderator sees the full record.</PageHeader>
      <ActionForm action={supportAction} className="max-w-xl space-y-4" resetOnSuccess>
        <div><label className="label" htmlFor="topic">Topic</label><select id="topic" name="topic" className="input" required>
          {[['account', 'My account'], ['order', 'An order'], ['booking', 'An appointment'], ['payment', 'A payment'], ['seller', 'Selling on UniHub'], ['safety', 'Safety concern'], ['other', 'Something else']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
        <div><label className="label" htmlFor="body">How can we help?</label><textarea id="body" name="body" required minLength={10} maxLength={4000} className="input" /></div>
        <SubmitButton>Send request</SubmitButton>
      </ActionForm>
      {rows.length > 0 && <section className="mt-12"><h2 className="text-xl">Your requests</h2>
        <ul>{rows.map((r) => <li key={r.id} className="border-b border-line py-3"><p className="flex items-center gap-3 text-sm text-muted">{formatDateTime(r.created_at)} · {r.topic} <StatusTag status={r.status} /></p><p className="mt-1">{r.body}</p></li>)}</ul></section>}
    </>
  );
}
