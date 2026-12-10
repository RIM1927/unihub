'use server';
import { redirect } from 'next/navigation';
import { authed, file, int, reqStr, str, uuid } from '@/lib/action';
import type { ActionResult } from '@/lib/errors';
import { AppError } from '@/lib/errors';
import { parseRinggit } from '@/lib/money';
import { tx } from '@/lib/db';
import { getSession } from '@/lib/session';
import { addToCart, placeOrder, setCartQuantity, transitionOrder, type OrderAction } from '@/server/orders';
import { createBooking, rescheduleBooking, transitionBooking } from '@/server/bookings';
import { acceptQuote, closeRequest, createRequest } from '@/server/requests';
import { openDispute, requestRefund, submitEvidence } from '@/server/payments';
import { createReview } from '@/server/reviews';
import { createReport, REPORT_REASONS } from '@/server/reports';
import { storeUpload } from '@/server/storage';
import { submitDocumentVerification, startInstitutionalVerification, confirmInstitutionalCode } from '@/server/universities';
import { openConversation, sendMessage, blockUser, unblockUser } from '@/server/messaging';
import { toActionError } from '@/lib/errors';

type R = ActionResult | null;
const payMethod = (fd: FormData) => {
  const m = str(fd, 'paymentMethod');
  if (m !== 'cash' && m !== 'duitnow_qr_direct') throw new AppError('invalid', 'Choose how you will pay.');
  return m;
};
const fulfilment = (fd: FormData) => {
  const f = str(fd, 'fulfilment');
  if (f !== 'campus_pickup' && f !== 'seller_delivery') throw new AppError('invalid', 'Choose pickup or delivery.');
  return f;
};

// ── Cart & checkout ──
export async function addToCartAction(_: R, fd: FormData) {
  return authed((db, a) => addToCart(db, a, uuid(fd, 'variantId'), int(fd, 'quantity') ?? 1), { revalidate: ['/cart'], message: 'Added to your cart.' });
}
export async function setQuantityAction(_: R, fd: FormData) {
  return authed((db, a) => setCartQuantity(db, a, uuid(fd, 'variantId'), int(fd, 'quantity') ?? 0), { revalidate: ['/cart'] });
}
export async function checkoutAction(_: R, fd: FormData): Promise<ActionResult> {
  const res = await authed((db, a) => placeOrder(db, a, {
    businessId: uuid(fd, 'businessId'), fulfilment: fulfilment(fd), pickupPointId: str(fd, 'pickupPointId'),
    deliveryLocation: str(fd, 'deliveryLocation'), paymentMethod: payMethod(fd), note: str(fd, 'note'), idempotencyKey: reqStr(fd, 'idempotencyKey'),
  }), { revalidate: ['/cart', '/account'], rate: { key: 'checkout', limit: 20, window: 600 } });
  if (!res.ok) return res;
  redirect(`/account/orders/${(res.data as { orderId: string }).orderId}?placed=1`);
}

// ── Orders (buyer side) ──
export async function buyerOrderAction(_: R, fd: FormData) {
  const action = str(fd, 'action') as OrderAction;
  if (!['cancel', 'confirm_received'].includes(action)) return { ok: false, error: 'Not allowed.' } as const;
  return authed((db, a) => transitionOrder(db, a, uuid(fd, 'orderId'), action, str(fd, 'reason')), { revalidate: ['/account'] });
}

// ── Bookings ──
export async function bookAction(_: R, fd: FormData): Promise<ActionResult> {
  const res = await authed((db, a) => createBooking(db, a, { listingId: uuid(fd, 'listingId'), startsAt: reqStr(fd, 'startsAt', 'A time'), paymentMethod: payMethod(fd), note: str(fd, 'note') }),
    { revalidate: ['/account'], rate: { key: 'book', limit: 20, window: 600 } });
  if (!res.ok) return res;
  redirect(`/account/bookings/${(res.data as { id: string }).id}?booked=1`);
}
export async function buyerBookingAction(_: R, fd: FormData) {
  return authed((db, a) => transitionBooking(db, a, uuid(fd, 'bookingId'), 'cancel', str(fd, 'reason')), { revalidate: ['/account'] });
}
export async function rescheduleAction(_: R, fd: FormData) {
  return authed((db, a) => rescheduleBooking(db, a, uuid(fd, 'bookingId'), reqStr(fd, 'startsAt', 'A new time')), { revalidate: ['/account', '/studio'], message: 'Booking moved.' });
}

// ── Requests ──
export async function requestAction(_: R, fd: FormData): Promise<ActionResult> {
  const res = await authed((db, a) => createRequest(db, a, uuid(fd, 'listingId'), reqStr(fd, 'details', 'Details'), str(fd, 'neededBy')), { rate: { key: 'request', limit: 10, window: 3600 } });
  if (!res.ok) return res;
  redirect(`/account/requests/${(res.data as { id: string }).id}`);
}
export async function acceptQuoteAction(_: R, fd: FormData): Promise<ActionResult> {
  const res = await authed((db, a) => acceptQuote(db, a, uuid(fd, 'requestId'), { fulfilment: fulfilment(fd), pickupPointId: str(fd, 'pickupPointId'), deliveryLocation: str(fd, 'deliveryLocation'), paymentMethod: payMethod(fd) }));
  if (!res.ok) return res;
  redirect(`/account/orders/${(res.data as { orderId: string }).orderId}?placed=1`);
}
export async function withdrawRequestAction(_: R, fd: FormData) {
  return authed((db, a) => closeRequest(db, a, uuid(fd, 'requestId'), 'withdrawn', str(fd, 'reason')), { revalidate: ['/account/requests'] });
}

// ── Payments, refunds, disputes ──
export async function evidenceAction(_: R, fd: FormData) {
  return authed(async (db, a) => {
    const f = file(fd, 'proof');
    const media = f ? await storeUpload(db, { ownerId: a.id, purpose: 'payment_evidence', file: f }) : null;
    await submitEvidence(db, a, uuid(fd, 'paymentId'), str(fd, 'reference'), media?.id ?? null);
  }, { revalidate: ['/account'], message: 'Sent to the seller. They will confirm once the money arrives.', rate: { key: 'evidence', limit: 10, window: 3600 } });
}
export async function refundRequestAction(_: R, fd: FormData) {
  return authed((db, a) => {
    const amount = parseRinggit(reqStr(fd, 'amount', 'Amount'));
    if (amount === null) throw new AppError('invalid', 'Enter an amount like 12.50');
    return requestRefund(db, a, uuid(fd, 'paymentId'), amount, reqStr(fd, 'reason', 'A reason'));
  }, { revalidate: ['/account'], message: 'Refund request sent to the seller.' });
}
export async function disputeAction(_: R, fd: FormData) {
  return authed((db, a) => openDispute(db, a, { orderId: str(fd, 'orderId') ?? undefined, bookingId: str(fd, 'bookingId') ?? undefined }, reqStr(fd, 'reason', 'A description')),
    { revalidate: ['/account', '/studio'], message: 'Dispute opened. A campus moderator will review it.' });
}

// ── Reviews & reports ──
export async function reviewAction(_: R, fd: FormData) {
  return authed((db, a) => createReview(db, a, { orderId: str(fd, 'orderId') ?? undefined, bookingId: str(fd, 'bookingId') ?? undefined }, int(fd, 'rating') ?? 0, str(fd, 'body')),
    { revalidate: ['/account'], message: 'Thanks — your review is live.' });
}
export async function reportAction(_: R, fd: FormData) {
  const type = str(fd, 'targetType') as 'listing' | 'business' | 'review' | 'message' | 'user';
  const reason = str(fd, 'reason') as keyof typeof REPORT_REASONS;
  return authed((db, a) => createReport(db, a, type, uuid(fd, 'targetId'), reason, str(fd, 'note')), { message: 'Report received. Moderators review reports daily.', rate: { key: 'report', limit: 20, window: 3600 } });
}

// ── Favourites ──
export async function favouriteAction(_: R, fd: FormData) {
  return authed(async (db, a) => {
    const id = uuid(fd, 'listingId');
    const r = await db.query(`delete from app.favourites where user_id=$1 and listing_id=$2`, [a.id, id]);
    if (!r.rowCount) await db.query(`insert into app.favourites (user_id, listing_id) values ($1,$2) on conflict do nothing`, [a.id, id]);
    return !r.rowCount;
  }, { revalidate: ['/account/favourites'] });
}
export async function saveBusinessAction(_: R, fd: FormData) {
  return authed(async (db, a) => {
    const id = uuid(fd, 'businessId');
    const r = await db.query(`delete from app.saved_businesses where user_id=$1 and business_id=$2`, [a.id, id]);
    if (!r.rowCount) await db.query(`insert into app.saved_businesses (user_id, business_id) values ($1,$2) on conflict do nothing`, [a.id, id]);
  }, { revalidate: ['/account/favourites'] });
}

// ── Verification ──
export async function startEmailVerificationAction(_: R, fd: FormData) {
  return authed((db, a) => startInstitutionalVerification(db, a, uuid(fd, 'universityId'), str(fd, 'campusId'), reqStr(fd, 'email', 'Your university email')),
    { revalidate: ['/account/verification'], message: 'Code sent. Check your university inbox.', rate: { key: 'uniemail', limit: 5, window: 3600 } });
}
export async function confirmCodeAction(_: R, fd: FormData) {
  return authed((db, a) => confirmInstitutionalCode(db, a, uuid(fd, 'requestId'), reqStr(fd, 'code', 'The code')),
    { revalidate: ['/account/verification', '/'], message: 'Verified. You can now order, book and sell on this campus.', rate: { key: 'unicode', limit: 10, window: 900 } });
}
export async function documentVerificationAction(_: R, fd: FormData) {
  return authed(async (db, a) => {
    const f = file(fd, 'document');
    if (!f) throw new AppError('invalid', 'Attach a photo or PDF of your student ID or offer letter.');
    if (!str(fd, 'consent')) throw new AppError('invalid', 'Please confirm you agree to the document being reviewed.');
    const m = await storeUpload(db, { ownerId: a.id, purpose: 'verification_document', file: f });
    await submitDocumentVerification(db, a, uuid(fd, 'universityId'), str(fd, 'campusId'), m.id);
  }, { revalidate: ['/account/verification'], message: 'Submitted. A campus moderator will review it, usually within two working days.', rate: { key: 'unidoc', limit: 5, window: 3600 } });
}

// ── Messaging ──
export async function sendMessageAction(_: R, fd: FormData) {
  return authed(async (db, a) => {
    const f = file(fd, 'attachment');
    const media = f ? await storeUpload(db, { ownerId: a.id, purpose: 'message_attachment', file: f }) : null;
    await sendMessage(db, a, uuid(fd, 'conversationId'), str(fd, 'body'), media?.id ?? null);
  }, { revalidate: ['/messages'], rate: { key: 'msg', limit: 60, window: 600 } });
}
export async function startConversation(fd: FormData) {
  const s = await getSession();
  if (!s) redirect('/sign-in');
  let id: string;
  try {
    id = await tx({ userId: s.actor.id }, (db) => openConversation(db, s.actor, {
      businessId: String(fd.get('businessId')), orderId: (fd.get('orderId') as string) || null, bookingId: (fd.get('bookingId') as string) || null,
      requestId: (fd.get('requestId') as string) || null, listingId: (fd.get('listingId') as string) || null,
    }));
  } catch (e) {
    const r = toActionError(e);
    redirect(`/messages?error=${encodeURIComponent(r.error)}`);
  }
  redirect(`/messages/${id}`);
}
export async function blockAction(_: R, fd: FormData) {
  const unblock = str(fd, 'unblock');
  return authed((db, a) => (unblock ? unblockUser(db, a, uuid(fd, 'userId')) : blockUser(db, a, uuid(fd, 'userId'))), { revalidate: ['/messages'], message: unblock ? 'Unblocked.' : 'Blocked. They can no longer message or order from you.' });
}

// ── Notifications & settings ──
export async function markNotificationsRead(_: R) {
  return authed(async (db, a) => { await db.query(`update app.notifications set read_at=now() where user_id=$1 and read_at is null`, [a.id]); }, { revalidate: ['/notifications'] });
}
export async function savePreferences(_: R, fd: FormData) {
  return authed(async (db, a) => {
    const types = fd.getAll('types').map(String);
    for (const t of types) {
      await db.query(`insert into app.notification_preferences (user_id, type, in_app, email) values ($1,$2,$3,$4)
                      on conflict (user_id, type) do update set in_app=excluded.in_app, email=excluded.email`, [a.id, t, fd.get(`in_app:${t}`) === 'on', fd.get(`email:${t}`) === 'on']);
    }
  }, { revalidate: ['/account/settings'], message: 'Preferences saved.' });
}
export async function saveProfile(_: R, fd: FormData) {
  return authed(async (db, a) => {
    const name = reqStr(fd, 'displayName', 'Name');
    if (name.length > 80) throw new AppError('invalid', 'Name is too long.');
    await db.query(`update app.profiles set display_name=$2, phone=$3, updated_at=now() where id=$1`, [a.id, name, str(fd, 'phone')]);
  }, { revalidate: ['/account'], message: 'Profile saved.' });
}
export async function supportAction(_: R, fd: FormData) {
  return authed(async (db, a) => {
    const topic = reqStr(fd, 'topic'), body = reqStr(fd, 'body', 'Message');
    await db.query(`insert into app.support_requests (user_id, email, name, topic, body) values ($1,$2,$3,$4,$5)`, [a.id, a.email, a.displayName, topic, body]);
  }, { revalidate: ['/account/support'], message: 'Request received. We reply in your notifications and by email.', rate: { key: 'support', limit: 5, window: 3600 } });
}

