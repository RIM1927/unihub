import { notFound } from 'next/navigation';
import { requireActor } from '@/lib/session';
import { read } from '@/lib/db';
import { formatDate, formatDateTime, localDateOf, addDays, nowMs } from "@/lib/time";
import { slotsFor } from '@/server/bookings';
import { KeyValue, PageHeader, Price, StatusTag } from '@/components/ui';
import { Timeline, PaymentSummary } from '@/components/transaction';
import { BuyerPaymentPanel, ReviewForm, DisputeForm } from '@/components/buyer-panels';
import { ActionForm, SubmitButton } from '@/components/forms';
import { buyerBookingAction, rescheduleAction, startConversation } from '@/actions/buyer';

export const metadata = { title: 'Appointment' };

export default async function BookingDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ booked?: string; date?: string }> }) {
  const actor = await requireActor('/account/bookings');
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await read({ userId: actor.id }, async (db) => {
    const k = (await db.query(
      `select k.*, l.title, s.duration_minutes, s.location_label, b.name as business_name, b.booking_cancel_cutoff_minutes, b.duitnow_qr_media_id
         from app.bookings k join app.listings l on l.id=k.listing_id join app.services s on s.listing_id=k.listing_id join app.seller_businesses b on b.id=k.business_id
        where k.id=$1 and k.buyer_id=$2`, [id, actor.id])).rows[0];
    if (!k) return null;
    const active = ['pending_approval', 'confirmed'].includes(k.status) && new Date(k.starts_at) > new Date();
    const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : localDateOf(new Date(k.starts_at));
    return {
      k, active, date,
      slots: active ? await slotsFor(db, k.listing_id, date, new Date(), k.id) : [],
      events: (await db.query(`select * from app.booking_events where booking_id=$1 order by id`, [id])).rows,
      payment: (await db.query(`select * from app.payments where booking_id=$1`, [id])).rows[0],
      evidence: (await db.query(`select e.* from app.payment_evidence e join app.payments p on p.id=e.payment_id where p.booking_id=$1`, [id])).rows,
      refunds: (await db.query(`select rr.* from app.refund_requests rr join app.payments p on p.id=rr.payment_id where p.booking_id=$1`, [id])).rows,
      review: (await db.query(`select rating, body from app.reviews where booking_id=$1`, [id])).rows[0],
      dispute: (await db.query(`select public_ref, status, resolution_note from app.disputes where booking_id=$1 order by created_at desc limit 1`, [id])).rows[0],
    };
  });
  if (!d) notFound();
  const { k, active, date, slots, events, payment, evidence, refunds, review, dispute } = d;
  const late = active && new Date(k.starts_at).getTime() - nowMs() < k.booking_cancel_cutoff_minutes * 60_000;
  return (
    <>
      <PageHeader eyebrow={`Appointment ${k.public_ref}`} title={k.title} actions={<StatusTag status={k.status} />}>{k.business_name}</PageHeader>
      {sp.booked && <p className="notice notice-ok mb-6">{k.status === 'confirmed' ? 'Booked and confirmed.' : 'Request sent. The seller will approve or decline it — you’ll be notified.'}</p>}
      <div className="grid gap-10 xl:grid-cols-[1.3fr_1fr]">
        <div className="space-y-10">
          <section><KeyValue items={[['When', formatDateTime(k.starts_at)], ['Length', `${k.duration_minutes} minutes`], ['Where', k.location_label ?? 'Confirmed by the seller'], ['Price', <Price key="p" sen={k.price_sen} />], ['Your note', k.buyer_note ?? '—']]} /></section>
          <section><h2 className="border-b-2 border-navy pb-2 text-xl">Payment</h2>
            <div className="mt-3 space-y-4"><PaymentSummary p={payment} /><BuyerPaymentPanel payment={payment} evidence={evidence} refunds={refunds} qrMediaId={k.duitnow_qr_media_id} /></div></section>
          {active && (
            <section><h2 className="border-b-2 border-navy pb-2 text-xl">Reschedule</h2>
              <form method="get" className="mt-3 flex items-end gap-2">
                <div><label className="label" htmlFor="date">Date</label><input id="date" name="date" type="date" min={localDateOf(new Date())} max={addDays(localDateOf(new Date()), 60)} defaultValue={date} className="input" /></div>
                <button className="btn btn-secondary">Show times</button>
              </form>
              {slots.length ? (
                <ActionForm action={rescheduleAction} className="mt-4 space-y-3">
                  <input type="hidden" name="bookingId" value={k.id} />
                  <fieldset><legend className="label">Open times on {formatDate(`${date}T12:00:00+08:00`)}</legend>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">{slots.map((s) => (
                      <label key={s.start.toISOString()}><input type="radio" name="startsAt" value={s.start.toISOString()} required className="peer sr-only" />
                        <span className="block cursor-pointer border border-line-strong bg-white py-2 text-center text-sm font-semibold tabular peer-checked:bg-navy peer-checked:text-ivory peer-focus-visible:outline peer-focus-visible:outline-2">{s.label}</span></label>))}</div></fieldset>
                  <SubmitButton className="btn btn-primary btn-sm">Move my appointment</SubmitButton>
                </ActionForm>
              ) : <p className="mt-3 text-muted">No other open times that day.</p>}
            </section>
          )}
          {k.status === 'completed' && <section><h2 className="border-b-2 border-navy pb-2 text-xl">Your review</h2>{review ? <p className="mt-3">{'★'.repeat(review.rating)} {review.body}</p> : <ReviewForm field="bookingId" id={k.id} />}</section>}
        </div>
        <aside className="space-y-6">
          <section><h2 className="border-b-2 border-navy pb-2 text-xl">History</h2><div className="mt-4"><Timeline events={events} /></div></section>
          <form action={startConversation}><input type="hidden" name="businessId" value={k.business_id} /><input type="hidden" name="bookingId" value={k.id} /><button className="btn btn-secondary w-full">Message the seller</button></form>
          {active && (
            <details className="panel panel-pad"><summary className="cursor-pointer font-semibold">Cancel appointment</summary>
              {late && <p className="notice notice-warn mt-3">This is within {Math.round(k.booking_cancel_cutoff_minutes / 60)} hours of the start time and will be recorded as a late cancellation.</p>}
              <ActionForm action={buyerBookingAction} className="mt-3 space-y-3"><input type="hidden" name="bookingId" value={k.id} />
                <label className="label" htmlFor="reason">Reason (optional)</label><textarea id="reason" name="reason" className="input !min-h-20" maxLength={300} />
                <SubmitButton className="btn btn-danger btn-sm">Cancel appointment</SubmitButton></ActionForm>
            </details>
          )}
          {dispute ? <p className="notice">Dispute {dispute.public_ref}: <StatusTag status={dispute.status} /></p> : ['confirmed', 'completed', 'no_show'].includes(k.status) && <DisputeForm field="bookingId" id={k.id} />}
        </aside>
      </div>
    </>
  );
}
