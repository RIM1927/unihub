'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { authed, bool, file, int, str, uuid, reqStr } from '@/lib/action';
import { AppError, invalid, type ActionResult } from '@/lib/errors';
import { parseRinggit } from '@/lib/money';
import type { Db } from '@/lib/db';
import type { Actor } from '@/server/actor';
import { assertBusinessMember } from '@/server/actor';
import {
  addBlockedDates, addPickupPoint, createBusiness, removeBlockedDates, removePickupPoint, setBookingSettings, setBusinessMedia,
  setWorkingHours, submitBusiness, updateBusiness, type BusinessInput, type HoursInput,
} from '@/server/businesses';
import { addVariant, adjustStock, attachListingMedia, createListing, removeListingMedia, setListingStatus, updateListing, updateVariant, type ListingType } from '@/server/listings';
import { transitionOrder, type OrderAction } from '@/server/orders';
import { rescheduleBooking, transitionBooking, type BookingAction } from '@/server/bookings';
import { closeRequest, quoteRequest } from '@/server/requests';
import { confirmPayment, decideRefund, markPaymentNotReceived, openDispute, recordRefund } from '@/server/payments';
import { submitSettlement } from '@/server/commission';
import { replyToReview } from '@/server/reviews';
import { storeUpload } from '@/server/storage';
import { BIZ_COOKIE } from '@/components/studio/constants';

type R = ActionResult | null;
const S = ['/studio'];

function money(fd: FormData, k: string, label: string, required = true): number | null {
  const raw = str(fd, k);
  if (raw === null) { if (required) throw invalid(`${label} is required.`); return null; }
  const v = parseRinggit(raw);
  if (v === null) throw invalid(`${label}: enter an amount like 12.50.`);
  return v;
}

function businessInput(fd: FormData): BusinessInput {
  const fee = money(fd, 'deliveryFee', 'Delivery fee', false) ?? 0;
  const cutoff = int(fd, 'cutoffMinutes') ?? 180;
  const pref = str(fd, 'contactPreference') === 'in_app_and_phone' ? 'in_app_and_phone' : 'in_app';
  return {
    name: reqStr(fd, 'name', 'Business name'),
    description: str(fd, 'description') ?? '',
    primaryCategoryId: str(fd, 'categoryId'),
    contactPreference: pref,
    contactPhone: pref === 'in_app_and_phone' ? str(fd, 'contactPhone') : null,
    acceptsCash: bool(fd, 'acceptsCash'),
    acceptsDuitnow: bool(fd, 'acceptsDuitnow'),
    offersPickup: bool(fd, 'offersPickup'),
    offersDelivery: bool(fd, 'offersDelivery'),
    deliveryFeeSen: fee,
    deliveryNote: str(fd, 'deliveryNote'),
    bookingCancelCutoffMinutes: cutoff,
  };
}

// ── Business ───────────────────────────────────────────────────────────
export async function selectBusiness(fd: FormData) {
  const id = String(fd.get('businessId') ?? '');
  (await cookies()).set(BIZ_COOKIE, id, { httpOnly: true, sameSite: 'lax', path: '/studio', secure: process.env.NODE_ENV === 'production' });
  redirect(String(fd.get('next') ?? '/studio').startsWith('/studio') ? String(fd.get('next') ?? '/studio') : '/studio');
}

export async function createBusinessAction(_: R, fd: FormData): Promise<ActionResult> {
  const res = await authed((db, a) => createBusiness(db, a, uuid(fd, 'universityId'), businessInput(fd)), { revalidate: S });
  if (res.ok && res.data) {
    (await cookies()).set(BIZ_COOKIE, (res.data as { id: string }).id, { httpOnly: true, sameSite: 'lax', path: '/studio' });
    redirect('/studio');
  }
  return res;
}

export async function updateBusinessAction(_: R, fd: FormData): Promise<ActionResult> {
  return authed((db, a) => updateBusiness(db, a, uuid(fd, 'businessId'), businessInput(fd)), { revalidate: S, message: 'Saved.' });
}

export async function submitBusinessAction(_: R, fd: FormData): Promise<ActionResult> {
  return authed((db, a) => submitBusiness(db, a, uuid(fd, 'businessId')), { revalidate: S, message: 'Submitted. A campus moderator will review your business.' });
}

export async function uploadBusinessMediaAction(_: R, fd: FormData): Promise<ActionResult> {
  return authed(async (db, a) => {
    const businessId = uuid(fd, 'businessId');
    assertBusinessMember(a, businessId);
    const field = str(fd, 'field');
    if (field !== 'logo' && field !== 'cover' && field !== 'duitnow_qr') throw invalid('Unknown upload.');
    if (field === 'duitnow_qr' && !bool(fd, 'attest')) throw invalid('Confirm that this QR belongs to your own account.');
    const f = file(fd, 'file');
    if (!f) throw invalid('Choose an image.');
    const purpose = field === 'logo' ? 'business_logo' : field === 'cover' ? 'business_cover' : 'duitnow_qr';
    const m = await storeUpload(db, { ownerId: a.id, purpose, file: f, altText: str(fd, 'alt') ?? undefined });
    await setBusinessMedia(db, a, businessId, field, m.id);
  }, { revalidate: S, message: 'Uploaded.', rate: { key: 'upload', limit: 30, window: 3600 } });
}

export async function addPickupAction(_: R, fd: FormData): Promise<ActionResult> {
  return authed((db, a) => addPickupPoint(db, a, uuid(fd, 'businessId'), reqStr(fd, 'label', 'Pickup point'), null), { revalidate: S, message: 'Pickup point added.' });
}
export async function removePickupAction(_: R, fd: FormData): Promise<ActionResult> {
  return authed((db, a) => removePickupPoint(db, a, uuid(fd, 'businessId'), uuid(fd, 'id')), { revalidate: S });
}

// ── Availability ───────────────────────────────────────────────────────
export async function saveHoursAction(_: R, fd: FormData): Promise<ActionResult> {
  const hours: HoursInput[] = [], breaks: HoursInput[] = [];
  for (let wd = 0; wd < 7; wd++) {
    for (let i = 0; i < 2; i++) {
      const s = str(fd, `h-${wd}-${i}-s`), e = str(fd, `h-${wd}-${i}-e`);
      if (s || e) { if (!s || !e) return { ok: false, error: 'Each working range needs a start and an end.' }; hours.push({ weekday: wd, start: s, end: e }); }
    }
    const bs = str(fd, `b-${wd}-s`), be = str(fd, `b-${wd}-e`);
    if (bs || be) { if (!bs || !be) return { ok: false, error: 'Each break needs a start and an end.' }; breaks.push({ weekday: wd, start: bs, end: be }); }
  }
  return authed((db, a) => setWorkingHours(db, a, uuid(fd, 'businessId'), hours, breaks), { revalidate: S, message: 'Working hours saved.' });
}
export async function addBlockedAction(_: R, fd: FormData): Promise<ActionResult> {
  return authed((db, a) => addBlockedDates(db, a, uuid(fd, 'businessId'), reqStr(fd, 'startsOn', 'Start date'), str(fd, 'endsOn') ?? reqStr(fd, 'startsOn', 'Start date'), str(fd, 'note')), { revalidate: S, message: 'Dates blocked.' });
}
export async function removeBlockedAction(_: R, fd: FormData): Promise<ActionResult> {
  return authed((db, a) => removeBlockedDates(db, a, uuid(fd, 'businessId'), uuid(fd, 'id')), { revalidate: S });
}
export async function bookingSettingsAction(_: R, fd: FormData): Promise<ActionResult> {
  return authed((db, a) => setBookingSettings(db, a, uuid(fd, 'businessId'), {
    minNoticeMinutes: int(fd, 'minNotice') ?? 120, maxDaysAhead: int(fd, 'maxDays') ?? 30, slotStepMinutes: int(fd, 'step') ?? 30,
  }), { revalidate: S, message: 'Booking settings saved.' });
}

// ── Listings ───────────────────────────────────────────────────────────
function serviceInput(fd: FormData) {
  const d = int(fd, 'duration');
  if (!d) throw invalid('Set a duration in minutes.');
  return { durationMinutes: d, bufferMinutes: int(fd, 'buffer') ?? 0, requiresApproval: bool(fd, 'requiresApproval'), locationLabel: str(fd, 'location'), isOnline: bool(fd, 'isOnline') };
}

export async function createListingAction(_: R, fd: FormData): Promise<ActionResult> {
  const type = str(fd, 'type') as ListingType;
  if (!['product', 'service_appointment', 'service_request'].includes(type)) return { ok: false, error: 'Choose a listing type.' };
  const res = await authed(async (db, a) => {
    const variants: { name: string; priceSen: number; stock: number }[] = [];
    if (type === 'product') {
      for (let i = 0; i < 5; i++) {
        const name = str(fd, `v-${i}-name`); const price = str(fd, `v-${i}-price`);
        if (!name && !price) continue;
        if (!name) throw invalid(`Option ${i + 1}: give it a name.`);
        const p = money(fd, `v-${i}-price`, `Option ${i + 1} price`)!;
        const stock = int(fd, `v-${i}-stock`) ?? 0;
        if (stock < 0) throw invalid('Stock cannot be negative.');
        variants.push({ name, priceSen: p, stock });
      }
    }
    return createListing(db, a, uuid(fd, 'businessId'), type, {
      title: reqStr(fd, 'title', 'Title'), description: str(fd, 'description') ?? '', categoryId: uuid(fd, 'categoryId'),
      basePriceSen: type === 'product' ? (variants.length ? Math.min(...variants.map((v) => v.priceSen)) : null) : type === 'service_request' ? money(fd, 'price', 'Starting price', false) : money(fd, 'price', 'Price'),
      priceNote: str(fd, 'priceNote'),
    }, { variants, service: type === 'service_appointment' ? serviceInput(fd) : undefined });
  }, { revalidate: S });
  if (res.ok && res.data) redirect(`/studio/listings/${(res.data as { id: string }).id}?created=1`);
  return res;
}

export async function updateListingAction(_: R, fd: FormData): Promise<ActionResult> {
  return authed(async (db, a) => {
    const type = str(fd, 'type');
    await updateListing(db, a, uuid(fd, 'listingId'), {
      title: reqStr(fd, 'title', 'Title'), description: str(fd, 'description') ?? '', categoryId: uuid(fd, 'categoryId'),
      basePriceSen: type === 'product' ? 0 : money(fd, 'price', 'Price', type === 'service_appointment'), priceNote: str(fd, 'priceNote'),
    }, type === 'service_appointment' ? serviceInput(fd) : undefined);
  }, { revalidate: S, message: 'Listing saved.' });
}

export async function listingStatusAction(_: R, fd: FormData): Promise<ActionResult> {
  const s = str(fd, 'status');
  if (s !== 'active' && s !== 'paused' && s !== 'draft') return { ok: false, error: 'Unknown status.' };
  return authed((db, a) => setListingStatus(db, a, uuid(fd, 'listingId'), s), { revalidate: S });
}

export async function addVariantAction(_: R, fd: FormData): Promise<ActionResult> {
  return authed((db, a) => addVariant(db, a, uuid(fd, 'listingId'), reqStr(fd, 'name', 'Option name'), money(fd, 'price', 'Price')!, int(fd, 'stock') ?? 0), { revalidate: S, message: 'Option added.', });
}
export async function updateVariantAction(_: R, fd: FormData): Promise<ActionResult> {
  return authed((db, a) => updateVariant(db, a, uuid(fd, 'variantId'), money(fd, 'price', 'Price')!, bool(fd, 'isActive')), { revalidate: S, message: 'Option updated.' });
}
export async function adjustStockAction(_: R, fd: FormData): Promise<ActionResult> {
  const reason = str(fd, 'reason') === 'correction' ? 'correction' : 'restock';
  return authed(async (db, a) => { const n = await adjustStock(db, a, uuid(fd, 'variantId'), int(fd, 'delta') ?? 0, reason); return n; }, { revalidate: S, message: 'Stock updated.' });
}
export async function uploadListingMediaAction(_: R, fd: FormData): Promise<ActionResult> {
  return authed(async (db, a) => {
    const f = file(fd, 'file');
    if (!f) throw invalid('Choose a file.');
    const isVideo = (f.type || '').startsWith('video/');
    const m = await storeUpload(db, { ownerId: a.id, purpose: isVideo ? 'listing_video' : 'listing_image', file: f, altText: str(fd, 'alt') ?? undefined });
    await attachListingMedia(db, a, uuid(fd, 'listingId'), m.id);
  }, { revalidate: S, message: 'Uploaded.', rate: { key: 'upload', limit: 30, window: 3600 } });
}
export async function removeListingMediaAction(_: R, fd: FormData): Promise<ActionResult> {
  return authed((db, a) => removeListingMedia(db, a, uuid(fd, 'listingId'), uuid(fd, 'mediaId')), { revalidate: S });
}

// ── Orders, bookings, requests ─────────────────────────────────────────
const ORDER_ACTIONS: OrderAction[] = ['accept', 'reject', 'start_preparing', 'mark_ready', 'out_for_delivery', 'complete', 'cancel'];
export async function orderAction(_: R, fd: FormData): Promise<ActionResult> {
  const act = str(fd, 'action') as OrderAction;
  if (!ORDER_ACTIONS.includes(act)) return { ok: false, error: 'Unknown action.' };
  return authed((db, a) => transitionOrder(db, a, uuid(fd, 'orderId'), act, str(fd, 'reason')), { revalidate: S, message: 'Order updated.' });
}

const BOOKING_ACTIONS: BookingAction[] = ['approve', 'decline', 'cancel', 'complete', 'no_show'];
export async function bookingAction(_: R, fd: FormData): Promise<ActionResult> {
  const act = str(fd, 'action') as BookingAction;
  if (!BOOKING_ACTIONS.includes(act)) return { ok: false, error: 'Unknown action.' };
  return authed((db, a) => transitionBooking(db, a, uuid(fd, 'bookingId'), act, str(fd, 'reason')), { revalidate: S, message: 'Booking updated.' });
}
export async function rescheduleAction(_: R, fd: FormData): Promise<ActionResult> {
  return authed((db, a) => rescheduleBooking(db, a, uuid(fd, 'bookingId'), reqStr(fd, 'startsAt', 'New time')), { revalidate: S, message: 'Booking rescheduled. The buyer has been notified.' });
}

export async function quoteAction(_: R, fd: FormData): Promise<ActionResult> {
  return authed((db, a) => quoteRequest(db, a, uuid(fd, 'requestId'), money(fd, 'quote', 'Quote')!, str(fd, 'note')), { revalidate: S, message: 'Quote sent.' });
}
export async function declineRequestAction(_: R, fd: FormData): Promise<ActionResult> {
  return authed((db, a) => closeRequest(db, a, uuid(fd, 'requestId'), 'declined', str(fd, 'reason')), { revalidate: S, message: 'Request declined.' });
}

// ── Payments ───────────────────────────────────────────────────────────
export async function confirmPaymentAction(_: R, fd: FormData): Promise<ActionResult> {
  return authed(async (db, a) => {
    const r = await confirmPayment(db, a, uuid(fd, 'paymentId'));
    return r;
  }, { revalidate: S, message: 'Payment marked as received.' });
}
export async function notReceivedAction(_: R, fd: FormData): Promise<ActionResult> {
  return authed((db, a) => markPaymentNotReceived(db, a, uuid(fd, 'paymentId'), reqStr(fd, 'note', 'Note')), { revalidate: S, message: 'Buyer notified that payment was not received.' });
}
export async function decideRefundAction(_: R, fd: FormData): Promise<ActionResult> {
  const approve = str(fd, 'decision') === 'approve';
  return authed((db, a) => decideRefund(db, a, uuid(fd, 'requestId'), approve, str(fd, 'note')), { revalidate: S, message: approve ? 'Refund recorded.' : 'Refund declined.' });
}
export async function recordRefundAction(_: R, fd: FormData): Promise<ActionResult> {
  return authed((db, a) => recordRefund(db, a, uuid(fd, 'paymentId'), money(fd, 'amount', 'Refund amount')!, reqStr(fd, 'reason', 'Reason')), { revalidate: S, message: 'Refund recorded.' });
}
export async function disputeAction(_: R, fd: FormData): Promise<ActionResult> {
  const orderId = str(fd, 'orderId'), bookingId = str(fd, 'bookingId');
  return authed((db, a) => openDispute(db, a, orderId ? { orderId: uuid(fd, 'orderId') } : bookingId ? { bookingId: uuid(fd, 'bookingId') } : (() => { throw new AppError('invalid', 'Missing reference.'); })(),
    reqStr(fd, 'reason', 'Reason')), { revalidate: S, message: 'Dispute opened. A moderator will review it.' });
}

// ── Finance, reviews ───────────────────────────────────────────────────
export async function settlementAction(_: R, fd: FormData): Promise<ActionResult> {
  return authed(async (db: Db, a: Actor) => {
    const businessId = uuid(fd, 'businessId');
    assertBusinessMember(a, businessId);
    const f = file(fd, 'evidence');
    const media = f ? await storeUpload(db, { ownerId: a.id, purpose: 'settlement_evidence', file: f }) : null;
    return submitSettlement(db, a, businessId, money(fd, 'amount', 'Amount')!, reqStr(fd, 'reference', 'Payment reference'), media?.id ?? null);
  }, { revalidate: S, message: 'Settlement submitted for review.' });
}
export async function replyReviewAction(_: R, fd: FormData): Promise<ActionResult> {
  return authed((db, a) => replyToReview(db, a, uuid(fd, 'reviewId'), reqStr(fd, 'reply', 'Reply')), { revalidate: S, message: 'Reply posted.' });
}
