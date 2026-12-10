import Link from 'next/link';
import { notFound } from 'next/navigation';
import { studio } from '@/components/studio/context';
import { read } from '@/lib/db';
import { requestDetail } from '@/server/studio-queries';
import { KeyValue, PageHeader, Price, StatusTag } from '@/components/ui';
import { ActionForm, SubmitButton } from '@/components/forms';
import { NoBusiness } from '@/components/studio/parts';
import { formatDate, formatDateTime } from '@/lib/time';
import { senToDecimal } from '@/lib/money';
import { declineRequestAction, quoteAction } from '@/actions/studio';

export const metadata = { title: 'Request' };

export default async function RequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { actor, biz } = await studio(`/studio/requests/${id}`);
  if (!biz) return <NoBusiness />;
  const r = await read({ userId: actor.id }, (db) => requestDetail(db, biz.id, id));
  if (!r) notFound();
  const open = ['open', 'quoted'].includes(r.status);
  return (
    <div className="max-w-3xl space-y-8">
      <PageHeader eyebrow={`Request · ${formatDateTime(r.created_at)}`} title={r.public_ref}
        actions={<Link className="btn btn-secondary btn-sm" href={`/messages/new?request=${r.id}`}>Message buyer</Link>}>
        <span className="inline-flex items-center gap-2"><StatusTag status={r.status} /> {r.title} · {r.buyer_name}</span>
      </PageHeader>
      <section className="panel panel-pad">
        <h2 className="eyebrow mb-2">What they need</h2>
        <p className="whitespace-pre-line">{r.details}</p>
        <div className="mt-4"><KeyValue items={[['Needed by', r.needed_by ? formatDate(r.needed_by) : 'Not specified'], ['Current quote', r.quote_sen ? <Price key="q" sen={r.quote_sen} /> : 'None yet'], ...(r.quote_note ? [['Your note', r.quote_note] as [string, string]] : [])]} /></div>
      </section>
      {r.status === 'accepted' && r.order_id && <p className="notice notice-ok">Quote accepted. <Link className="link" href={`/studio/orders/${r.order_id}`}>Go to order {r.order_ref}</Link>.</p>}
      {open && (
        <section className="panel panel-pad" aria-labelledby="q">
          <h2 id="q" className="mb-4 text-xl">{r.status === 'quoted' ? 'Update your quote' : 'Send a quote'}</h2>
          <ActionForm action={quoteAction}>
            <input type="hidden" name="requestId" value={r.id} />
            <div className="max-w-xs"><label className="label" htmlFor="quote">Price (RM)</label><input id="quote" name="quote" className="input" inputMode="decimal" required defaultValue={r.quote_sen ? senToDecimal(r.quote_sen) : ''} /></div>
            <div><label className="label" htmlFor="note">Note to buyer</label><textarea id="note" name="note" className="input" maxLength={1000} defaultValue={r.quote_note ?? ''} placeholder="What’s included, timing, pickup or delivery." /></div>
            <p className="hint">Delivery fees are added at checkout if the buyer chooses delivery.</p>
            <SubmitButton>Send quote</SubmitButton>
          </ActionForm>
          <ActionForm action={declineRequestAction} className="mt-6 flex flex-wrap items-end gap-2 border-t border-line pt-4">
            <input type="hidden" name="requestId" value={r.id} />
            <div className="min-w-64 flex-1"><label className="label" htmlFor="reason">Or decline (optional reason)</label><input id="reason" name="reason" className="input" /></div>
            <SubmitButton className="btn btn-danger">Decline request</SubmitButton>
          </ActionForm>
        </section>
      )}
    </div>
  );
}
