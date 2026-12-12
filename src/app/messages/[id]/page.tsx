import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireActor } from '@/lib/session';
import { read } from '@/lib/db';
import { readConversation } from '@/server/messaging';
import { formatDateTime } from '@/lib/time';
import { ActionForm, ActionButton, SubmitButton } from '@/components/forms';
import { blockAction, reportAction, sendMessageAction } from '@/actions/buyer';
import { AutoRefresh } from '@/components/auto-refresh';

export default async function Thread({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor('/messages');
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  let data;
  try { data = await read({ userId: actor.id }, (db) => readConversation(db, actor, id)); } catch { notFound(); }
  const { conversation: c, messages } = data;
  const iAmBuyer = c.side === 'buyer';
  const other = iAmBuyer ? c.business_name : c.buyer_name;
  const link = c.order_id ? (iAmBuyer ? `/account/orders/${c.order_id}` : `/studio/orders/${c.order_id}`) : c.booking_id ? (iAmBuyer ? `/account/bookings/${c.booking_id}` : `/studio/bookings/${c.booking_id}`) : c.service_request_id ? (iAmBuyer ? `/account/requests/${c.service_request_id}` : `/studio/requests/${c.service_request_id}`) : null;
  const blocked = (await read({ userId: actor.id }, (db) => db.query(`select 1 from app.blocks where blocker_id=$1 and blocked_id=$2`, [actor.id, c.buyer_id]))).rowCount;
  return (
    <section aria-labelledby="thread-title" className="flex flex-col border border-line bg-white">
      <AutoRefresh seconds={15} />
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
        <div><h2 id="thread-title" className="text-xl">{other}</h2>
          {link && <Link href={link} className="link text-sm">{c.order_ref ?? c.booking_ref ?? c.request_ref}</Link>}</div>
        {!iAmBuyer && <ActionButton action={blockAction} fields={{ userId: c.buyer_id, ...(blocked ? { unblock: '1' } : {}) }} label={blocked ? 'Unblock buyer' : 'Block buyer'} className="btn btn-quiet btn-sm" />}
      </header>
      <ol className="flex max-h-[55vh] flex-col gap-3 overflow-y-auto px-5 py-4" aria-live="polite">
        {messages.length === 0 && <li className="text-center text-sm text-muted">Say hello. Keep payments and arrangements in UniHub so there’s a record if anything goes wrong.</li>}
        {messages.map((m: { id: string; body: string | null; created_at: string; sender_id: string; sender_name: string; attachment_media_id: string | null; attachment_mime: string | null; is_hidden: boolean }) => {
          const mine = m.sender_id === actor.id;
          return (
            <li key={m.id} className={`max-w-[80%] ${mine ? 'self-end text-right' : 'self-start'}`}>
              <div className={`inline-block px-3.5 py-2 text-left text-[0.9375rem] ${mine ? 'bg-navy text-ivory' : 'bg-steel-sunk text-ink'}`}>
                {m.is_hidden ? <em>Hidden by a moderator</em> : <>
                  {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
                  {m.attachment_media_id && <a href={`/media/${m.attachment_media_id}`} target="_blank" rel="noopener" className="underline">{m.attachment_mime?.startsWith('image/') ? 'View image' : 'Open attachment'}</a>}
                </>}
              </div>
              <p className="mt-0.5 text-xs text-muted">{mine ? 'You' : m.sender_name} · {formatDateTime(m.created_at)}
                {!mine && !m.is_hidden && (
                  <details className="inline-block"><summary className="ml-2 inline cursor-pointer underline">Report</summary>
                    <ActionForm action={reportAction} className="mt-2 flex gap-2"><input type="hidden" name="targetType" value="message" /><input type="hidden" name="targetId" value={m.id} />
                      <select name="reason" className="input !min-h-8 text-xs" aria-label="Reason"><option value="harassment">Harassment</option><option value="scam_or_fraud">Scam</option><option value="offensive">Offensive</option><option value="other">Other</option></select>
                      <SubmitButton className="btn btn-danger btn-sm">Report</SubmitButton></ActionForm></details>)}
              </p>
            </li>
          );
        })}
      </ol>
      <ActionForm action={sendMessageAction} className="space-y-2 border-t border-line p-4" resetOnSuccess>
        <input type="hidden" name="conversationId" value={id} />
        <label htmlFor="body" className="sr-only">Message</label>
        <textarea id="body" name="body" maxLength={4000} className="input !min-h-20" placeholder={`Message ${other}`} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-sm"><span className="sr-only">Attach image or PDF</span><input name="attachment" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="text-sm" /></label>
          <SubmitButton pendingText="Sending…">Send</SubmitButton>
        </div>
      </ActionForm>
    </section>
  );
}
