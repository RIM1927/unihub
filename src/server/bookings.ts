import 'server-only';
import type { Db } from '@/lib/db';
import { isPgError } from '@/lib/db';
import { publicRef } from '@/lib/crypto';
import { conflict, forbidden, invalid, notFound } from '@/lib/errors';
import { formatDateTime, localDateOf } from '@/lib/time';
import type { Actor } from './actor';
import { assertCanTransact, businessRole, can } from './actor';
import { audit } from './audit';
import { activePolicy, evaluateCommission } from './commission';
import { notify, notifyBusiness } from './notify';
import { failPendingPayment } from './payments';
import { generateSlots, type Slot } from './slots';

const ACTIVE = ['pending_approval', 'confirmed'];

export async function serviceListing(db: Db, listingId: string) {
  const r = await db.query(
    `select l.id, l.title, l.status, l.type, l.university_id, l.business_id, l.base_price_sen, l.category_id,
            s.duration_minutes, s.buffer_minutes, s.requires_approval, s.location_label, s.is_online,
            b.status as business_status, b.accepts_cash, b.accepts_duitnow, (b.duitnow_qr_media_id is not null) as has_qr,
            b.booking_cancel_cutoff_minutes,
            coalesce(bs.min_notice_minutes, 120) as min_notice, coalesce(bs.max_days_ahead, 30) as max_days, coalesce(bs.slot_step_minutes, 30) as step
       from app.listings l join app.services s on s.listing_id = l.id
       join app.seller_businesses b on b.id = l.business_id
       left join app.booking_settings bs on bs.business_id = b.id
      where l.id = $1`, [listingId]);
  if (!r.rowCount) throw notFound('Service not found.');
  return r.rows[0];
}

/** Available slots for a service on a local date, excluding `ignoreBookingId` (used when rescheduling). */
export async function slotsFor(db: Db, listingId: string, date: string, now = new Date(), ignoreBookingId: string | null = null): Promise<Slot[]> {
  const s = await serviceListing(db, listingId);
  if (s.status !== 'active' || s.business_status !== 'approved') return [];
  const [hours, breaks, blocked, busy] = await Promise.all([
    db.query(`select weekday, to_char(start_time,'HH24:MI') as start, to_char(end_time,'HH24:MI') as "end" from app.working_hours where business_id=$1`, [s.business_id]),
    db.query(`select weekday, to_char(start_time,'HH24:MI') as start, to_char(end_time,'HH24:MI') as "end" from app.working_breaks where business_id=$1`, [s.business_id]),
    db.query(`select starts_on, ends_on from app.blocked_dates where business_id=$1 and ends_on >= $2::date - 1`, [s.business_id, date]),
    // Occupied ranges across all buyers, via a security-definer function that exposes times only.
    db.query(`select starts as s, ends as e from app.busy_ranges($1, ($2::date - 1)::timestamptz, ($2::date + 2)::timestamptz)
               where ($3::uuid is null or booking_id <> $3)`, [s.business_id, date, ignoreBookingId]),
  ]);
  return generateSlots({
    date, now,
    hours: hours.rows, breaks: breaks.rows,
    blocked: blocked.rows.map((b) => ({ startsOn: b.starts_on, endsOn: b.ends_on })),
    busy: busy.rows.map((b) => ({ start: new Date(b.s), end: new Date(b.e) })),
    durationMinutes: s.duration_minutes, bufferMinutes: s.buffer_minutes, stepMinutes: s.step,
    minNoticeMinutes: s.min_notice, maxDaysAhead: s.max_days,
  });
}

export interface BookingInput { listingId: string; startsAt: string; paymentMethod: 'cash' | 'duitnow_qr_direct'; note: string | null }

/**
 * Create a booking. The requested start must be one of the server-computed slots; the database's
 * exclusion constraint is the final guard against two buyers taking the same time concurrently.
 */
export async function createBooking(db: Db, actor: Actor, input: BookingInput) {
  const s = await serviceListing(db, input.listingId);
  if (s.type !== 'service_appointment' || s.status !== 'active' || s.business_status !== 'approved') throw invalid('This service is not taking bookings.');
  assertCanTransact(actor, s.university_id);
  if (businessRole(actor, s.business_id)) throw invalid('You can’t book your own service.');
  if (input.paymentMethod === 'cash' && !s.accepts_cash) throw invalid('This seller does not accept cash.');
  if (input.paymentMethod === 'duitnow_qr_direct' && !(s.accepts_duitnow && s.has_qr)) throw invalid('This seller does not accept DuitNow QR.');
  const start = new Date(input.startsAt);
  if (Number.isNaN(start.getTime())) throw invalid('Choose a time.');
  const slots = await slotsFor(db, input.listingId, localDateOf(start));
  if (!slots.some((x) => x.start.getTime() === start.getTime())) throw conflict('That time is not available any more. Pick another slot.');
  const end = new Date(start.getTime() + s.duration_minutes * 60_000);
  const blockEnd = new Date(end.getTime() + s.buffer_minutes * 60_000);
  const policy = await activePolicy(db, s.university_id, s.category_id);
  const status = s.requires_approval ? 'pending_approval' : 'confirmed';
  let id: string, ref: string;
  try {
    await db.query('savepoint book');
    const r = await db.query(
      `insert into app.bookings (public_ref, university_id, business_id, listing_id, buyer_id, status, starts_at, ends_at, during, price_sen, buyer_note, commission_policy_id, commission_rate_bps)
       values ($1,$2,$3,$4,$5,$6,$7,$8, tstzrange($7,$9,'[)'), $10,$11,$12,$13) returning id, public_ref`,
      [publicRef('BK'), s.university_id, s.business_id, s.id, actor.id, status, start, end, blockEnd, s.base_price_sen, input.note?.trim() || null, policy?.id ?? null, policy?.rate_bps ?? null]);
    await db.query('release savepoint book');
    id = r.rows[0].id; ref = r.rows[0].public_ref;
  } catch (e) {
    if (isPgError(e, '23P01')) { await db.query('rollback to savepoint book'); throw conflict('Someone just booked that time. Pick another slot.'); }
    throw e;
  }
  await db.query(`insert into app.payments (booking_id, university_id, business_id, buyer_id, method, amount_sen) values ($1,$2,$3,$4,$5,$6)`,
    [id, s.university_id, s.business_id, actor.id, input.paymentMethod, s.base_price_sen]);
  await db.query(`insert into app.booking_events (booking_id, from_status, to_status, new_starts_at, actor_id, actor_role) values ($1,null,$2,$3,$4,'buyer')`, [id, status, start, actor.id]);
  await audit(db, { actorId: actor.id, action: 'booking.created', entityType: 'booking', entityId: id, universityId: s.university_id });
  await notifyBusiness(db, s.business_id, 'booking_new', `${status === 'confirmed' ? 'New booking' : 'Booking request'} ${ref}`, `${s.title} · ${formatDateTime(start)}`, `/studio/bookings/${id}`);
  return { id, publicRef: ref, status };
}

export type BookingAction = 'approve' | 'decline' | 'cancel' | 'complete' | 'no_show' | 'expire';

export async function transitionBooking(db: Db, actor: Actor | null, bookingId: string, action: BookingAction, reason: string | null = null, now = new Date()) {
  const r = await db.query(`select b.*, l.title, sb.booking_cancel_cutoff_minutes from app.bookings b join app.listings l on l.id=b.listing_id join app.seller_businesses sb on sb.id=b.business_id where b.id=$1 for update of b`, [bookingId]);
  if (!r.rowCount) throw notFound('Booking not found.');
  const b = r.rows[0];
  const isBuyer = !!actor && b.buyer_id === actor.id;
  const isSeller = !!actor && !!businessRole(actor, b.business_id);
  const isStaff = !!actor && can(actor, 'dispute.resolve', b.university_id);
  let to: string;
  let role: 'buyer' | 'seller' | 'system' | 'admin';
  const start = new Date(b.starts_at);
  switch (action) {
    case 'approve':
      if (!isSeller) throw forbidden(); role = 'seller';
      if (b.status !== 'pending_approval') throw conflict('Only booking requests can be approved.');
      to = 'confirmed'; break;
    case 'decline':
      if (!isSeller) throw forbidden(); role = 'seller';
      if (b.status !== 'pending_approval') throw conflict('Only booking requests can be declined.');
      if (!reason?.trim()) throw invalid('Give a reason.');
      to = 'declined'; break;
    case 'cancel':
      if (!ACTIVE.includes(b.status)) throw conflict('This booking is not active.');
      if (isSeller) { role = 'seller'; to = 'cancelled_by_seller'; if (!reason?.trim()) throw invalid('Give the buyer a reason.'); }
      else if (isBuyer) {
        role = 'buyer'; to = 'cancelled_by_buyer';
        if (start.getTime() <= now.getTime()) throw conflict('This appointment has already started.');
        const late = start.getTime() - now.getTime() < b.booking_cancel_cutoff_minutes * 60_000;
        if (late) reason = `Late cancellation${reason ? `: ${reason}` : ''}`;
      } else if (isStaff) { role = 'admin'; to = 'cancelled_by_seller'; }
      else throw forbidden();
      break;
    case 'complete':
      if (!isSeller) throw forbidden(); role = 'seller';
      if (b.status !== 'confirmed') throw conflict('Only confirmed bookings can be completed.');
      if (start.getTime() > now.getTime()) throw conflict('You can complete the booking once it has started.');
      to = 'completed'; break;
    case 'no_show':
      if (!isSeller) throw forbidden(); role = 'seller';
      if (b.status !== 'confirmed') throw conflict('Only confirmed bookings can be marked as no-show.');
      if (now.getTime() < start.getTime() + 15 * 60_000) throw conflict('Wait at least 15 minutes after the start time.');
      to = 'no_show'; break;
    case 'expire':
      if (actor) throw forbidden(); role = 'system';
      if (b.status !== 'pending_approval') throw conflict('Not pending.');
      to = 'expired'; break;
    default: throw invalid('Unknown action.');
  }
  await db.query(`update app.bookings set status=$2::app.booking_status, completed_at = case when $2::text='completed' then now() else completed_at end, updated_at=now() where id=$1`, [bookingId, to]);
  await db.query(`insert into app.booking_events (booking_id, from_status, to_status, actor_id, actor_role, reason) values ($1,$2,$3,$4,$5,$6)`, [bookingId, b.status, to, actor?.id ?? null, role, reason]);
  if (['declined', 'cancelled_by_buyer', 'cancelled_by_seller', 'expired', 'no_show'].includes(to)) {
    const p = await db.query(`select id from app.payments where booking_id=$1`, [bookingId]);
    if (to !== 'no_show') await failPendingPayment(db, p.rows[0].id, actor?.id ?? null, `Booking ${to.replace(/_/g, ' ')}`);
  }
  if (to === 'completed') await evaluateCommission(db, { bookingId });
  await audit(db, { actorId: actor?.id ?? null, action: `booking.${action}`, entityType: 'booking', entityId: bookingId, universityId: b.university_id, details: { from: b.status, to, reason } });
  const msg = `${b.title} · ${formatDateTime(start)}`;
  if (role !== 'buyer') await notify(db, b.buyer_id, 'booking_update', `Booking ${b.public_ref}: ${to.replace(/_/g, ' ')}`, reason ? `${msg}\n${reason}` : msg, `/account/bookings/${bookingId}`);
  if (role !== 'seller') await notifyBusiness(db, b.business_id, 'booking_update', `Booking ${b.public_ref}: ${to.replace(/_/g, ' ')}`, reason ? `${msg}\n${reason}` : msg, `/studio/bookings/${bookingId}`);
  return to;
}

/** Move a booking to another available slot. The exclusion constraint still applies. */
export async function rescheduleBooking(db: Db, actor: Actor, bookingId: string, newStartIso: string, now = new Date()) {
  const r = await db.query(`select b.*, s.duration_minutes, s.buffer_minutes, l.title from app.bookings b join app.services s on s.listing_id=b.listing_id join app.listings l on l.id=b.listing_id where b.id=$1 for update of b`, [bookingId]);
  if (!r.rowCount) throw notFound();
  const b = r.rows[0];
  const isBuyer = b.buyer_id === actor.id, isSeller = !!businessRole(actor, b.business_id);
  if (!isBuyer && !isSeller) throw forbidden();
  if (!ACTIVE.includes(b.status)) throw conflict('Only active bookings can be rescheduled.');
  if (new Date(b.starts_at).getTime() <= now.getTime()) throw conflict('This appointment has already started.');
  if (b.reschedule_count >= 3) throw conflict('This booking has been rescheduled too many times. Cancel and rebook instead.');
  const start = new Date(newStartIso);
  if (Number.isNaN(start.getTime())) throw invalid('Choose a time.');
  const slots = await slotsFor(db, b.listing_id, localDateOf(start), now, bookingId);
  if (!slots.some((x) => x.start.getTime() === start.getTime())) throw conflict('That time is not available. Pick another slot.');
  const end = new Date(start.getTime() + b.duration_minutes * 60_000);
  const blockEnd = new Date(end.getTime() + b.buffer_minutes * 60_000);
  try {
    await db.query('savepoint resched');
    await db.query(`update app.bookings set starts_at=$2, ends_at=$3, during=tstzrange($2,$4,'[)'), reschedule_count = reschedule_count + 1, updated_at=now() where id=$1`, [bookingId, start, end, blockEnd]);
    await db.query('release savepoint resched');
  } catch (e) {
    if (isPgError(e, '23P01')) { await db.query('rollback to savepoint resched'); throw conflict('Someone just booked that time. Pick another slot.'); }
    throw e;
  }
  await db.query(`insert into app.booking_events (booking_id, from_status, to_status, old_starts_at, new_starts_at, actor_id, actor_role, reason) values ($1,$2,$2,$3,$4,$5,$6,'Rescheduled')`,
    [bookingId, b.status, b.starts_at, start, actor.id, isSeller ? 'seller' : 'buyer']);
  await audit(db, { actorId: actor.id, action: 'booking.rescheduled', entityType: 'booking', entityId: bookingId, universityId: b.university_id, details: { from: b.starts_at, to: start } });
  const msg = `${b.title} moved to ${formatDateTime(start)}`;
  if (isSeller) await notify(db, b.buyer_id, 'booking_update', `Booking ${b.public_ref} rescheduled`, msg, `/account/bookings/${bookingId}`);
  else await notifyBusiness(db, b.business_id, 'booking_update', `Booking ${b.public_ref} rescheduled`, msg, `/studio/bookings/${bookingId}`);
}

export async function expireStaleBookingRequests(db: Db, now = new Date()) {
  const r = await db.query(`select id from app.bookings where status='pending_approval' and starts_at <= $1 limit 200`, [now]);
  for (const b of r.rows) await transitionBooking(db, null, b.id, 'expire', 'Not approved before the start time', now);
  return r.rowCount ?? 0;
}
