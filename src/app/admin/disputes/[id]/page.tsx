import Link from 'next/link';
import { notFound } from 'next/navigation';
import { read } from '@/lib/db';
import { UUID_RE } from '@/lib/action';
import { disputeDetail, scopeOf } from '@/server/admin-queries';
import { AdminShell, staff, Timeline, when } from '@/components/admin/kit';
import { PaymentPanel } from '@/components/admin/payment-panel';
import { ActionForm, SubmitButton } from '@/components/forms';
import { KeyValue, PageHeader, Price, StatusTag } from '@/components/ui';
import { resolveDisputeAction } from '@/actions/admin';

export default async function DisputeDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const actor = await staff(`/admin/disputes/${id}`);
  const d = await read({ userId: actor.id }, (db) => disputeDetail(db, scopeOf(actor, 'dispute.resolve'), id));
  if (!d) notFound();
  const { dispute, source, payment, events } = d;
  const srcHref = dispute.order_id ? `/admin/orders/${dispute.order_id}` : `/admin/bookings/${dispute.booking_id}`;
  return (
    <AdminShell actor={actor} active="/admin/disputes">
      <PageHeader eyebrow={`Dispute · ${dispute.short_name}`} title={dispute.public_ref} actions={<StatusTag status={dispute.status} />}>
        Opened by {dispute.opened_by_email} on {when(dispute.created_at)}.
      </PageHeader>
      <div className="grid gap-6 xl:grid-cols-[1fr_24rem]">
        <div className="space-y-6">
          <section className="panel panel-pad">
            <h2 className="mb-3 text-xl">What happened</h2>
            <p className="whitespace-pre-wrap">{dispute.reason}</p>
            {dispute.resolution_note && <p className="notice mt-4">Resolution: {dispute.resolution_note} {dispute.resolved_by_email && `— ${dispute.resolved_by_email}, ${when(dispute.resolved_at)}`}</p>}
          </section>
          <section className="panel panel-pad">
            <h2 className="mb-3 text-xl">{dispute.order_id ? 'Order' : 'Booking'}</h2>
            <KeyValue items={[
              ['Reference', <Link key="l" className="link" href={srcHref}>{source?.public_ref}</Link>],
              ['Status', source ? <StatusTag key="s" status={source.status} /> : '—'],
              ['Amount', <Price key="a" sen={source?.amount_sen} />],
            ]} />
            <h3 className="mb-2 mt-5 text-base">Timeline</h3>
            <Timeline items={events.map((e) => ({ at: e.created_at, title: `${e.from_status ?? 'created'} → ${e.to_status}`, detail: e.reason, who: e.actor_role }))} />
          </section>
          {payment && <PaymentPanel d={payment} />}
        </div>
        {dispute.status === 'open' && (
          <aside className="panel panel-pad h-fit">
            <h2 className="mb-3 text-xl">Resolve</h2>
            <ActionForm action={resolveDisputeAction}>
              <input type="hidden" name="id" value={dispute.id} />
              <fieldset className="space-y-2">
                <legend className="label">Outcome</legend>
                <label className="flex items-center gap-2"><input type="radio" name="outcome" value="resolved_buyer" className="check" required /> In the buyer’s favour</label>
                <label className="flex items-center gap-2"><input type="radio" name="outcome" value="resolved_seller" className="check" /> In the seller’s favour</label>
                <label className="flex items-center gap-2"><input type="radio" name="outcome" value="closed" className="check" /> Closed without decision</label>
              </fieldset>
              <div>
                <label htmlFor="refund" className="label">Refund to record (RM, optional)</label>
                <input id="refund" name="refund" inputMode="decimal" className="input" placeholder="0.00" />
                <p className="hint">Only for buyer-favour outcomes on confirmed payments. Records that the seller returned this amount; it does not transfer money.</p>
              </div>
              <div>
                <label htmlFor="note" className="label">Resolution note (shared with both sides)</label>
                <textarea id="note" name="note" className="input" required minLength={5} />
              </div>
              <SubmitButton>Record resolution</SubmitButton>
            </ActionForm>
          </aside>
        )}
      </div>
    </AdminShell>
  );
}
