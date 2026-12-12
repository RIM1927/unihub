import 'server-only';
import type { Db } from '@/lib/db';
import { conflict, invalid, notFound } from '@/lib/errors';
import { isPgError } from '@/lib/db';
import type { Actor } from './actor';
import { assertBusinessMember, assertCan, assertCanTransact } from './actor';
import { audit } from './audit';
import { notify } from './notify';

export function slugify(s: string) {
  return s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 60) || 'item';
}

export interface BusinessInput {
  name: string; description: string; primaryCategoryId: string | null;
  contactPreference: 'in_app' | 'in_app_and_phone'; contactPhone: string | null;
  acceptsCash: boolean; acceptsDuitnow: boolean; offersPickup: boolean; offersDelivery: boolean;
  deliveryFeeSen: number; deliveryNote: string | null; bookingCancelCutoffMinutes: number;
}

export async function createBusiness(db: Db, actor: Actor, universityId: string, input: BusinessInput) {
  assertCanTransact(actor, universityId);
  const owned = await db.query(`select count(*)::int n from app.seller_businesses where owner_id=$1`, [actor.id]);
  if (owned.rows[0].n >= 3) throw invalid('You can run up to three businesses.');
  let slug = slugify(input.name);
  const taken = await db.query(`select 1 from app.seller_businesses where university_id=$1 and slug=$2`, [universityId, slug]);
  if (taken.rowCount) slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
  try {
    const r = await db.query(
      `insert into app.seller_businesses (university_id, owner_id, primary_category_id, slug, name, description, contact_preference, contact_phone,
         accepts_cash, accepts_duitnow, offers_pickup, offers_delivery, delivery_fee_sen, delivery_note, booking_cancel_cutoff_minutes)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) returning id`,
      [universityId, actor.id, input.primaryCategoryId, slug, input.name.trim(), input.description.trim(), input.contactPreference, input.contactPhone,
       input.acceptsCash, input.acceptsDuitnow, input.offersPickup, input.offersDelivery, input.deliveryFeeSen, input.deliveryNote, input.bookingCancelCutoffMinutes]);
    const id = r.rows[0].id as string;
    await db.query(`insert into app.business_members (business_id, user_id, role) values ($1,$2,'owner')`, [id, actor.id]);
    await db.query(`insert into app.booking_settings (business_id) values ($1)`, [id]);
    await audit(db, { actorId: actor.id, action: 'business.create', entityType: 'business', entityId: id, universityId });
    return { id, slug };
  } catch (e) {
    if (isPgError(e, '23514')) throw invalid('Check your payment and fulfilment choices: pick at least one of each, and keep delivery fees at RM 10 or less.');
    throw e;
  }
}

export async function updateBusiness(db: Db, actor: Actor, businessId: string, input: BusinessInput) {
  assertBusinessMember(actor, businessId);
  try {
    await db.query(
      `update app.seller_businesses set name=$2, description=$3, primary_category_id=$4, contact_preference=$5, contact_phone=$6,
         accepts_cash=$7, accepts_duitnow=$8, offers_pickup=$9, offers_delivery=$10, delivery_fee_sen=$11, delivery_note=$12,
         booking_cancel_cutoff_minutes=$13, updated_at=now() where id=$1`,
      [businessId, input.name.trim(), input.description.trim(), input.primaryCategoryId, input.contactPreference, input.contactPhone,
       input.acceptsCash, input.acceptsDuitnow, input.offersPickup, input.offersDelivery, input.deliveryFeeSen, input.deliveryNote, input.bookingCancelCutoffMinutes]);
  } catch (e) {
    if (isPgError(e, '23514')) throw invalid('Pick at least one payment method and one fulfilment option; delivery fee max RM 10.');
    throw e;
  }
  await audit(db, { actorId: actor.id, action: 'business.update', entityType: 'business', entityId: businessId });
}

export async function setBusinessMedia(db: Db, actor: Actor, businessId: string, field: 'logo' | 'cover' | 'duitnow_qr', mediaId: string) {
  assertBusinessMember(actor, businessId);
  const col = { logo: 'logo_media_id', cover: 'cover_media_id', duitnow_qr: 'duitnow_qr_media_id' }[field];
  await db.query(`update app.seller_businesses set ${col}=$2, updated_at=now() where id=$1`, [businessId, mediaId]);
  await audit(db, { actorId: actor.id, action: `business.set_${field}`, entityType: 'business', entityId: businessId });
}

/** Readiness checklist shown in onboarding; submission requires all items except optional ones. */
export async function onboardingChecklist(db: Db, businessId: string) {
  const b = (await db.query(`select * from app.seller_businesses where id=$1`, [businessId])).rows[0];
  const pickup = (await db.query(`select count(*)::int n from app.business_pickup_points where business_id=$1 and is_active`, [businessId])).rows[0].n;
  const listings = (await db.query(`select count(*)::int n from app.listings where business_id=$1 and status <> 'removed'`, [businessId])).rows[0].n;
  const services = (await db.query(`select count(*)::int n from app.listings where business_id=$1 and type='service_appointment' and status <> 'removed'`, [businessId])).rows[0].n;
  const hours = (await db.query(`select count(*)::int n from app.working_hours where business_id=$1`, [businessId])).rows[0].n;
  const items = [
    { key: 'profile', label: 'Business name and description', done: !!b.name && b.description.length >= 20 },
    { key: 'pickup', label: 'At least one pickup point (or delivery only)', done: pickup > 0 || (b.offers_delivery && !b.offers_pickup) },
    { key: 'payments', label: 'Payment methods (DuitNow needs your QR)', done: b.accepts_cash || (b.accepts_duitnow && !!b.duitnow_qr_media_id) },
    { key: 'listing', label: 'Your first listing', done: listings > 0 },
    { key: 'hours', label: 'Working hours (needed for appointment services)', done: services === 0 || hours > 0 },
  ];
  return { items, ready: items.every((i) => i.done), status: b.status as string };
}

export async function submitBusiness(db: Db, actor: Actor, businessId: string) {
  assertBusinessMember(actor, businessId);
  const { ready, status } = await onboardingChecklist(db, businessId);
  if (!['draft', 'rejected'].includes(status)) throw invalid('This business has already been submitted.');
  if (!ready) throw invalid('Finish the checklist before submitting.');
  await db.query(`update app.seller_businesses set status='submitted', status_reason=null, updated_at=now() where id=$1`, [businessId]);
  await audit(db, { actorId: actor.id, action: 'business.submit', entityType: 'business', entityId: businessId });
}

export async function reviewBusiness(db: Db, actor: Actor, businessId: string, decision: 'approved' | 'rejected' | 'suspended' | 'reinstated', reason: string | null, verifiedBusiness = false) {
  const r = await db.query(`select id, university_id, owner_id, status, name from app.seller_businesses where id=$1 for update`, [businessId]);
  if (!r.rowCount) throw notFound();
  const b = r.rows[0];
  assertCan(actor, 'business.review', b.university_id);
  const allowed: Record<string, string[]> = { approved: ['submitted'], rejected: ['submitted'], suspended: ['approved'], reinstated: ['suspended'] };
  if (!allowed[decision].includes(b.status)) throw conflict(`Cannot ${decision} a business that is ${b.status}.`);
  if ((decision === 'rejected' || decision === 'suspended') && !reason?.trim()) throw invalid('A reason is required.');
  const next = decision === 'reinstated' ? 'approved' : decision;
  await db.query(
    `update app.seller_businesses set status=$2::app.business_status, status_reason=$3, verified_business = case when $2::text='approved' then ($4::boolean or verified_business) else verified_business end,
       approved_at = case when $2::text='approved' and approved_at is null then now() else approved_at end, updated_at=now() where id=$1`,
    [businessId, next, reason, verifiedBusiness]);
  if (decision === 'suspended') await db.query(`update app.listings set status='paused' where business_id=$1 and status='active'`, [businessId]);
  await audit(db, { actorId: actor.id, action: `business.${decision}`, entityType: 'business', entityId: businessId, universityId: b.university_id, details: { reason, verifiedBusiness } });
  await notify(db, b.owner_id, 'business', `${b.name}: ${decision === 'approved' ? 'approved — your storefront is live' : decision}`, reason ?? undefined, '/studio');
}

// ── Pickup points, hours, breaks, blocked dates ───────────────────────

export async function addPickupPoint(db: Db, actor: Actor, businessId: string, label: string, campusId: string | null) {
  assertBusinessMember(actor, businessId);
  await db.query(`insert into app.business_pickup_points (business_id, label, campus_id) values ($1,$2,$3)`, [businessId, label.trim(), campusId]);
}
export async function removePickupPoint(db: Db, actor: Actor, businessId: string, id: string) {
  assertBusinessMember(actor, businessId);
  await db.query(`update app.business_pickup_points set is_active=false where id=$1 and business_id=$2`, [id, businessId]);
}

export interface HoursInput { weekday: number; start: string; end: string }
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function setWorkingHours(db: Db, actor: Actor, businessId: string, hours: HoursInput[], breaks: HoursInput[]) {
  assertBusinessMember(actor, businessId);
  for (const h of [...hours, ...breaks]) {
    if (!(h.weekday >= 0 && h.weekday <= 6) || !HHMM.test(h.start) || !HHMM.test(h.end) || h.end <= h.start) throw invalid('Each time range needs a start before its end (HH:MM).');
  }
  await db.query(`delete from app.working_hours where business_id=$1`, [businessId]);
  await db.query(`delete from app.working_breaks where business_id=$1`, [businessId]);
  for (const h of hours) await db.query(`insert into app.working_hours (business_id, weekday, start_time, end_time) values ($1,$2,$3,$4)`, [businessId, h.weekday, h.start, h.end]);
  for (const h of breaks) await db.query(`insert into app.working_breaks (business_id, weekday, start_time, end_time) values ($1,$2,$3,$4)`, [businessId, h.weekday, h.start, h.end]);
  await audit(db, { actorId: actor.id, action: 'business.hours_updated', entityType: 'business', entityId: businessId });
}

export async function addBlockedDates(db: Db, actor: Actor, businessId: string, startsOn: string, endsOn: string, note: string | null) {
  assertBusinessMember(actor, businessId);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startsOn) || !/^\d{4}-\d{2}-\d{2}$/.test(endsOn) || endsOn < startsOn) throw invalid('Enter a valid date range.');
  await db.query(`insert into app.blocked_dates (business_id, starts_on, ends_on, note) values ($1,$2,$3,$4)`, [businessId, startsOn, endsOn, note]);
}
export async function removeBlockedDates(db: Db, actor: Actor, businessId: string, id: string) {
  assertBusinessMember(actor, businessId);
  await db.query(`delete from app.blocked_dates where id=$1 and business_id=$2`, [id, businessId]);
}

export async function setBookingSettings(db: Db, actor: Actor, businessId: string, s: { minNoticeMinutes: number; maxDaysAhead: number; slotStepMinutes: number }) {
  assertBusinessMember(actor, businessId);
  try {
    await db.query(
      `insert into app.booking_settings (business_id, min_notice_minutes, max_days_ahead, slot_step_minutes) values ($1,$2,$3,$4)
       on conflict (business_id) do update set min_notice_minutes=excluded.min_notice_minutes, max_days_ahead=excluded.max_days_ahead, slot_step_minutes=excluded.slot_step_minutes`,
      [businessId, s.minNoticeMinutes, s.maxDaysAhead, s.slotStepMinutes]);
  } catch (e) {
    if (isPgError(e, '23514')) throw invalid('Notice 0–10080 minutes, 1–120 days ahead, slot step 15/30/60.');
    throw e;
  }
}
