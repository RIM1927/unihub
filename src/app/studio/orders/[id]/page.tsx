import Link from 'next/link';
import { notFound } from 'next/navigation';
import { studio } from '@/components/studio/context';
import { read } from '@/lib/db';
import { orderDetail, paymentBlock } from '@/server/studio-queries';
import { canTransition, type OrderAction, type OrderStatus } from '@/server/orders';
import { KeyValue, PageHeader, Price, StatusTag } from '@/components/ui';
import { ActionButton, ActionForm, SubmitButton } from '@/components/forms';
import { NoBusiness, PaymentPanel, Timeline } from '@/components/studio/parts';
import { formatDateTime } from '@/lib/time';
import { orderAction } from '@/actions/studio';

export const metadata = { title: 'Order' };

const LABELS: Partial<Record<OrderAction, string>> = {
  accept: 'Accept order', start_preparing: 'Start preparing', mark_ready: 'Mark ready for pickup', out_for_delivery: 'Out for delivery', complete: 'Mark completed',
};

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { actor, biz } = await studio(`/studio/orders/${id}`);
  if (!biz) return <NoBusiness />;
  const data = await read({ userId: actor.id }, async (db) => {
    const d = await orderDetail(db, biz.id, id);
    return d ? { ...d, pay: await paymentBlock(db, { orderId: id }) } : null;
  });
  if (!data) notFound();
  const { o, items, events, pay } = data;
  const st = o.status as OrderStatus;
  const forward = (Object.keys(LABELS) as OrderAction[]).filter((a) => canTransition(a, st, 'seller', o.fulfilment));
  const canReject = canTransition('reject', st, 'seller', o.fulfilment);
  const canCancel = canTransition('cancel', st, 'seller', o.fulfilment);

  return (
    <div className="space-y-8">
      <PageHeader eyebrow={`Order · placed ${formatDateTime(o.placed_at)}`} title={o.public_ref}
        actions={<Link className="btn btn-secondary btn-sm" href={`/messages/new?order=${o.id}`}>Message buyer</Link>}>
        <span className="inline-flex flex-wrap items-center gap-2"><StatusTag status={o.status} /> <span>for {o.buyer_name}</span>{o.open_disputes > 0 && <span className="tag tag-danger">Dispute open</span>}</span>
      </PageHeader>

      {st === 'pending_acceptance' && <p className="notice notice-warn">Accept or reject by {formatDateTime(o.accept_by)}. After that the order expires and stock is released.</p>}

      {(forward.length > 0 || canReject || canCancel) && (
        <section className="panel panel-pad" aria-label="Order actions">
          <div className="flex flex-wrap items-start gap-3">
            {forward.map((a) => <ActionButton key={a} action={orderAction} fields={{ orderId: o.id, action: a }} label={LABELS[a]!} className="btn btn-primary" />)}
          </div>
          {(canReject || canCancel) && (
            <ActionForm action={orderAction} className="mt-5 flex flex-wrap items-end gap-2 border-t border-line pt-4">
              <input type="hidden" name="orderId" value={o.id} />
              <input type="hidden" name="action" value={canReject ? 'reject' : 'cancel'} />
              <div className="min-w-64 flex-1"><label className="label" htmlFor="reason">{canReject ? 'Reject with a reason' : 'Cancel with a reason'}</label><input id="reason" name="reason" className="input" required placeholder="The buyer will see this" /></div>
              <SubmitButton className="btn btn-danger">{canReject ? 'Reject order' : 'Cancel order'}</SubmitButton>
            </ActionForm>
          )}
        </section>
      )}

      <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-8">
          <section aria-labelledby="it">
            <h2 id="it" className="mb-3 text-xl">Items</h2>
            <table className="table">
              <thead><tr><th>Item</th><th className="text-right">Qty</th><th className="text-right">Unit</th><th className="text-right">Total</th></tr></thead>
              <tbody>
                {items.map((i) => <tr key={i.id}><td className="font-semibold">{i.title_snapshot}{i.variant_snapshot && <span className="block text-sm font-normal text-muted">{i.variant_snapshot}</span>}</td><td className="text-right tabular">{i.quantity}</td><td className="text-right"><Price sen={i.unit_price_sen} /></td><td className="text-right"><Price sen={i.line_total_sen} /></td></tr>)}
              </tbody>
              <tfoot>
                {o.delivery_fee_sen > 0 && <tr><td colSpan={3} className="text-right">Delivery</td><td className="text-right"><Price sen={o.delivery_fee_sen} /></td></tr>}
                <tr><td colSpan={3} className="text-right font-bold">Total</td><td className="text-right font-bold"><Price sen={o.total_sen} /></td></tr>
              </tfoot>
            </table>
          </section>
          <section className="panel panel-pad" aria-labelledby="ful">
            <h2 id="ful" className="mb-3 text-xl">Fulfilment</h2>
            <KeyValue items={[
              ['Method', o.fulfilment === 'campus_pickup' ? 'Campus pickup' : 'Seller delivery'],
              [o.fulfilment === 'campus_pickup' ? 'Pickup point' : 'Deliver to', o.pickup_label ?? o.location_text ?? '—'],
              ...(o.contact_note ? [['Contact note', o.contact_note] as [string, string]] : []),
              ['Buyer note', o.buyer_note ?? '—'],
              ...(o.request_ref ? [['From request', o.request_ref] as [string, string]] : []),
            ]} />
          </section>
          {pay && <PaymentPanel block={pay} source={{ orderId: o.id }} />}
        </div>
        <section aria-labelledby="tl">
          <h2 id="tl" className="mb-3 text-xl">Timeline</h2>
          <Timeline events={events} />
        </section>
      </div>
    </div>
  );
}
