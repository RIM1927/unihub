import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireActor } from '@/lib/session';
import { read } from '@/lib/db';
import { formatDateTime } from '@/lib/time';
import { formatRM } from '@/lib/money';
import { canTransition } from '@/server/orders';
import { KeyValue, PageHeader, Price, StatusTag } from '@/components/ui';
import { Timeline, PaymentSummary } from '@/components/transaction';
import { BuyerPaymentPanel, ReviewForm, DisputeForm } from '@/components/buyer-panels';
import { ActionForm, SubmitButton } from '@/components/forms';
import { buyerOrderAction, startConversation } from '@/actions/buyer';

export const metadata = { title: 'Order' };

export default async function OrderDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ placed?: string }> }) {
  const actor = await requireActor('/account/orders');
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await read({ userId: actor.id }, async (db) => {
    const o = (await db.query(
      `select o.*, b.name as business_name, b.slug as business_slug, b.id as business_id, u.slug as university_slug, pp.label as pickup_label, od.location_text, b.duitnow_qr_media_id
         from app.orders o join app.seller_businesses b on b.id=o.business_id join app.universities u on u.id=o.university_id
         left join app.business_pickup_points pp on pp.id=o.pickup_point_id left join app.order_deliveries od on od.order_id=o.id
        where o.id=$1 and o.buyer_id=$2`, [id, actor.id])).rows[0];
    if (!o) return null;
    return {
      o,
      items: (await db.query(`select * from app.order_items where order_id=$1`, [id])).rows,
      events: (await db.query(`select * from app.order_events where order_id=$1 order by id`, [id])).rows,
      payment: (await db.query(`select * from app.payments where order_id=$1`, [id])).rows[0],
      evidence: (await db.query(`select e.* from app.payment_evidence e join app.payments p on p.id=e.payment_id where p.order_id=$1 order by e.created_at`, [id])).rows,
      refunds: (await db.query(`select rr.* from app.refund_requests rr join app.payments p on p.id=rr.payment_id where p.order_id=$1 order by rr.created_at`, [id])).rows,
      review: (await db.query(`select rating, body from app.reviews where order_id=$1`, [id])).rows[0],
      dispute: (await db.query(`select public_ref, status, resolution_note from app.disputes where order_id=$1 order by created_at desc limit 1`, [id])).rows[0],
    };
  });
  if (!d) notFound();
  const { o, items, events, payment, evidence, refunds, review, dispute } = d;
  const canCancel = canTransition('cancel', o.status, 'buyer', o.fulfilment);
  const canReceive = canTransition('confirm_received', o.status, 'buyer', o.fulfilment);
  return (
    <>
      <PageHeader eyebrow={`Order ${o.public_ref}`} title={o.business_name} actions={<StatusTag status={o.status} />}>
        Placed {formatDateTime(o.placed_at)}
      </PageHeader>
      {sp.placed && <p className="notice notice-ok mb-6">Order placed. The seller has until {formatDateTime(o.accept_by)} to accept it — you’ll get a notification.</p>}
      <div className="grid gap-10 xl:grid-cols-[1.3fr_1fr]">
        <div className="space-y-10">
          <section>
            <h2 className="border-b-2 border-navy pb-2 text-xl">Items</h2>
            <table className="table mt-2"><tbody>
              {items.map((i) => <tr key={i.id}><td>{i.title_snapshot}<div className="text-sm text-muted">{i.variant_snapshot}</div></td><td className="tabular">{formatRM(i.unit_price_sen)} × {i.quantity}</td><td className="text-right"><Price sen={i.line_total_sen} /></td></tr>)}
              {o.delivery_fee_sen > 0 && <tr><td colSpan={2}>Delivery fee</td><td className="text-right"><Price sen={o.delivery_fee_sen} /></td></tr>}
              <tr><td colSpan={2} className="font-bold">Total</td><td className="text-right font-bold"><Price sen={o.total_sen} /></td></tr>
            </tbody></table>
          </section>
          <section>
            <h2 className="border-b-2 border-navy pb-2 text-xl">Pickup or delivery</h2>
            <div className="mt-3"><KeyValue items={[
              ['Method', o.fulfilment === 'campus_pickup' ? 'Campus pickup' : 'Seller delivery'],
              [o.fulfilment === 'campus_pickup' ? 'Pickup point' : 'Deliver to', o.pickup_label ?? o.location_text ?? '—'],
              ['Your note', o.buyer_note ?? '—'],
            ]} /></div>
          </section>
          <section>
            <h2 className="border-b-2 border-navy pb-2 text-xl">Payment</h2>
            <div className="mt-3 space-y-4">
              <PaymentSummary p={payment} />
              <BuyerPaymentPanel payment={payment} evidence={evidence} refunds={refunds} qrMediaId={o.duitnow_qr_media_id} />
            </div>
          </section>
          {o.status === 'completed' && (
            <section><h2 className="border-b-2 border-navy pb-2 text-xl">Your review</h2>
              {review ? <p className="mt-3">{'★'.repeat(review.rating)} {review.body}</p> : <ReviewForm field="orderId" id={o.id} />}</section>
          )}
        </div>
        <aside className="space-y-8">
          <section><h2 className="border-b-2 border-navy pb-2 text-xl">Progress</h2><div className="mt-4"><Timeline events={events} /></div></section>
          <section className="space-y-3">
            <form action={startConversation}><input type="hidden" name="businessId" value={o.business_id} /><input type="hidden" name="orderId" value={o.id} /><button className="btn btn-secondary w-full">Message the seller</button></form>
            {canReceive && (
              <ActionForm action={buyerOrderAction}><input type="hidden" name="orderId" value={o.id} /><input type="hidden" name="action" value="confirm_received" />
                <SubmitButton className="btn btn-primary w-full">I’ve received my order</SubmitButton></ActionForm>
            )}
            {canCancel && (
              <details className="panel panel-pad"><summary className="cursor-pointer font-semibold">Cancel this order</summary>
                <ActionForm action={buyerOrderAction} className="mt-3 space-y-3"><input type="hidden" name="orderId" value={o.id} /><input type="hidden" name="action" value="cancel" />
                  <label className="label" htmlFor="reason">Reason</label><textarea id="reason" name="reason" required className="input !min-h-20" maxLength={300} />
                  <SubmitButton className="btn btn-danger btn-sm">Cancel order</SubmitButton></ActionForm>
              </details>
            )}
            {dispute ? <p className="notice">Dispute {dispute.public_ref}: <StatusTag status={dispute.status} />{dispute.resolution_note && <span className="mt-1 block">{dispute.resolution_note}</span>}</p>
              : !['pending_acceptance'].includes(o.status) && <DisputeForm field="orderId" id={o.id} />}
            <Link href={`/campus/${o.university_slug}/${o.business_slug}`} className="btn btn-quiet">Visit storefront</Link>
          </section>
        </aside>
      </div>
    </>
  );
}
