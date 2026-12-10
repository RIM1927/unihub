import Link from 'next/link';
import { notFound } from 'next/navigation';
import { studio } from '@/components/studio/context';
import { read } from '@/lib/db';
import { bookingDetail, paymentBlock } from '@/server/studio-queries';
import { slotsFor } from '@/server/bookings';
import { KeyValue, PageHeader, Price, StatusTag } from '@/components/ui';
import { ActionButton, ActionForm, SubmitButton } from '@/components/forms';
import { NoBusiness, PaymentPanel, Timeline } from '@/components/studio/parts';
import { addDays, formatDate, formatDateTime, localDateOf, nowMs } from '@/lib/time';
import { bookingAction, rescheduleAction } from '@/actions/studio';

export const metadata = { title: 'Appointment' };

export default async function BookingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ date?: string }> }) {
  const { id } = await params;
  const { date } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { actor, biz } = await studio(`/studio/bookings/${id}`);
  if (!biz) return <NoBusiness />;
  const data = await read({ userId: actor.id }, async (db) => {
    const d = await bookingDetail(db, biz.id, id);
    return d ? { ...d, pay: await paymentBlock(db, { bookingId: id }) } : null;
  });
  if (!data) notFound();
  const { b, events, pay } = data;
  const now = nowMs();
  const started = new Date(b.starts_at).getTime() <= now;
  const active = ['pending_approval', 'confirmed'].includes(b.status);
  const today = localDateOf(new Date());
  const pickDate = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
  const slots = active && !started && pickDate ? await read({ userId: actor.id }, (db) => slotsFor(db, b.listing_id, pickDate, new Date(), b.id)) : [];

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Appointment" title={`${b.title} · ${formatDateTime(b.starts_at)}`}
        actions={<Link className="btn btn-secondary btn-sm" href={`/messages/new?booking=${b.id}`}>Message buyer</Link>}>
        <span className="inline-flex items-center gap-2"><StatusTag status={b.status} /> {b.public_ref} · {b.buyer_name}</span>
      </PageHeader>

      {active && (
        <section className="panel panel-pad space-y-4" aria-label="Booking actions">
          {b.status === 'pending_approval' && (
            <div className="flex flex-wrap items-end gap-3">
              <ActionButton action={bookingAction} fields={{ bookingId: b.id, action: 'approve' }} label="Approve booking" className="btn btn-primary" />
              <ActionForm action={bookingAction} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="bookingId" value={b.id} /><input type="hidden" name="action" value="decline" />
                <div><label className="label" htmlFor="dr">Decline reason</label><input id="dr" name="reason" className="input" required /></div>
                <SubmitButton className="btn btn-danger">Decline</SubmitButton>
              </ActionForm>
            </div>
          )}
          {b.status === 'confirmed' && (
            <div className="flex flex-wrap items-start gap-3">
              {started ? (
                <>
                  <ActionButton action={bookingAction} fields={{ bookingId: b.id, action: 'complete' }} label="Mark completed" className="btn btn-primary" />
                  <ActionButton action={bookingAction} fields={{ bookingId: b.id, action: 'no_show' }} label="Buyer did not show up" className="btn btn-secondary" />
                </>
              ) : <p className="text-sm text-muted">You can mark the appointment completed once it has started. No-show can be recorded 15 minutes after the start.</p>}
            </div>
          )}
          {!started && (
            <ActionForm action={bookingAction} className="flex flex-wrap items-end gap-2 border-t border-line pt-4">
              <input type="hidden" name="bookingId" value={b.id} /><input type="hidden" name="action" value="cancel" />
              <div className="min-w-64 flex-1"><label className="label" htmlFor="cr">Cancel with a reason</label><input id="cr" name="reason" className="input" required placeholder="The buyer will see this" /></div>
              <SubmitButton className="btn btn-danger">Cancel booking</SubmitButton>
            </ActionForm>
          )}
        </section>
      )}

      {active && !started && (
        <section className="panel panel-pad" aria-labelledby="rs">
          <h2 id="rs" className="mb-3 text-xl">Reschedule</h2>
          <form className="flex flex-wrap items-end gap-2">
            <div><label className="label" htmlFor="date">New date</label><input id="date" name="date" type="date" className="input" min={today} max={addDays(today, 120)} defaultValue={pickDate ?? ''} required /></div>
            <button className="btn btn-secondary">Show free times</button>
          </form>
          {pickDate && (slots.length === 0 ? <p className="mt-3 text-sm text-muted">No free times on {formatDate(pickDate)}.</p> : (
            <ActionForm action={rescheduleAction} className="mt-4 space-y-3">
              <input type="hidden" name="bookingId" value={b.id} />
              <fieldset><legend className="label">Free times on {formatDate(pickDate)}</legend>
                <div className="flex flex-wrap gap-2">
                  {slots.map((s) => (
                    <label key={s.label} className="cursor-pointer border border-line-strong px-3 py-2 text-sm font-semibold has-[:checked]:bg-navy has-[:checked]:text-ivory has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-navy">
                      <input type="radio" name="startsAt" value={s.start.toISOString()} className="sr-only" required /> {s.label}
                    </label>
                  ))}
                </div>
              </fieldset>
              <SubmitButton>Move booking</SubmitButton>
            </ActionForm>
          ))}
        </section>
      )}

      <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-8">
          <section className="panel panel-pad">
            <KeyValue items={[
              ['When', `${formatDateTime(b.starts_at)} (${b.duration_minutes} min)`],
              ['Where', b.location_label ?? '—'],
              ['Price', <Price key="p" sen={b.price_sen} />],
              ['Buyer note', b.buyer_note ?? '—'],
              ['Rescheduled', `${b.reschedule_count} time(s)`],
            ]} />
          </section>
          {pay && <PaymentPanel block={pay} source={{ bookingId: b.id }} />}
        </div>
        <section aria-labelledby="tl"><h2 id="tl" className="mb-3 text-xl">History</h2><Timeline events={events} /></section>
      </div>
    </div>
  );
}
