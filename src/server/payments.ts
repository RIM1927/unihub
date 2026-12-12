import 'server-only';
import type { Db } from '@/lib/db';
import { publicRef } from '@/lib/crypto';
import { conflict, forbidden, invalid, notFound } from '@/lib/errors';
import type { Actor } from './actor';
import { businessRole, can } from './actor';
import { audit } from './audit';
import { adjustCommissionForRefund, evaluateCommission } from './commission';
import { notify, notifyBusiness } from './notify';
import { formatRM } from '@/lib/money';

/**
 * Manual payment ledger for Cash and seller-owned DuitNow QR. UniHub never receives these funds.
 * Evidence (a reference or screenshot) never changes status: only the seller (business member) or
 * an authorised reviewer confirms receipt.
 */
export interface PaymentProvider {
  readonly id: string;
  /** Future: start a provider-hosted payment. Not implemented: no licensed provider is configured. */
  createIntent?(input: { paymentId: string; amountSen: number; currency: 'MYR'; idempotencyKey: string }): Promise<{ providerRef: string; redirectUrl?: string }>;
  parseWebhook?(req: Request): Promise<{ providerRef: string; status: 'succeeded' | 'failed' | 'refunded'; amountSen: number }>;
}
export const manualProvider: PaymentProvider = { id: 'manual' };

async function loadPayment(db: Db, paymentId: string) {
  const r = await db.query(`select * from app.payments where id=$1 for update`, [paymentId]);
  if (!r.rowCount) throw notFound('Payment not found.');
  return r.rows[0];
}

function sourceOf(p: { order_id: string | null; booking_id: string | null }) {
  return p.order_id ? { orderId: p.order_id as string } : { bookingId: p.booking_id as string };
}
function linkOf(p: { order_id: string | null; booking_id: string | null }, side: 'buyer' | 'seller') {
  if (p.order_id) return side === 'buyer' ? `/account/orders/${p.order_id}` : `/studio/orders/${p.order_id}`;
  return side === 'buyer' ? `/account/bookings/${p.booking_id}` : `/studio/bookings/${p.booking_id}`;
}

export async function submitEvidence(db: Db, actor: Actor, paymentId: string, reference: string | null, mediaId: string | null) {
  const p = await loadPayment(db, paymentId);
  if (p.buyer_id !== actor.id) throw forbidden();
  if (p.status !== 'pending') throw conflict('This payment is no longer awaiting confirmation.');
  if (!reference?.trim() && !mediaId) throw invalid('Add a payment reference or a screenshot.');
  await db.query(`insert into app.payment_evidence (payment_id, submitted_by, reference_text, media_id) values ($1,$2,$3,$4)`,
    [paymentId, actor.id, reference?.trim() || null, mediaId]);
  await audit(db, { actorId: actor.id, action: 'payment.evidence_submitted', entityType: 'payment', entityId: paymentId, universityId: p.university_id });
  await notifyBusiness(db, p.business_id, 'payment_update', 'Buyer submitted payment details', 'Check your bank or e-wallet, then confirm receipt.', linkOf(p, 'seller'));
}

/** Seller (or authorised reviewer) confirms money was received. Duplicate confirmations are no-ops. */
export async function confirmPayment(db: Db, actor: Actor, paymentId: string): Promise<'confirmed' | 'already_confirmed'> {
  const p = await loadPayment(db, paymentId);
  const isSeller = !!businessRole(actor, p.business_id);
  if (!isSeller && !can(actor, 'payment.review', p.university_id)) throw forbidden('Only the seller or an authorised reviewer can confirm a payment.');
  if (p.buyer_id === actor.id) throw forbidden('You cannot confirm your own payment.');
  if (p.status === 'confirmed') return 'already_confirmed';
  if (p.status !== 'pending') throw conflict(`A ${p.status} payment cannot be confirmed.`);
  const receipt = publicRef('RC');
  await db.query(`update app.payments set status='confirmed', confirmed_by=$2, confirmed_at=now(), receipt_no=$3, updated_at=now() where id=$1`, [paymentId, actor.id, receipt]);
  await db.query(`insert into app.payment_events (payment_id, from_status, to_status, amount_sen, actor_id, note) values ($1,'pending','confirmed',$2,$3,$4)`,
    [paymentId, p.amount_sen, actor.id, isSeller ? 'Seller confirmed receipt' : 'Confirmed by reviewer']);
  await audit(db, { actorId: actor.id, action: 'payment.confirmed', entityType: 'payment', entityId: paymentId, universityId: p.university_id, details: { amountSen: p.amount_sen, method: p.method } });
  await evaluateCommission(db, sourceOf(p));
  await notify(db, p.buyer_id, 'payment_update', 'Payment confirmed', `Receipt ${receipt}`, linkOf(p, 'buyer'));
  return 'confirmed';
}

/** Seller reports that the money did not arrive. */
export async function markPaymentNotReceived(db: Db, actor: Actor, paymentId: string, note: string) {
  const p = await loadPayment(db, paymentId);
  if (!businessRole(actor, p.business_id) && !can(actor, 'payment.review', p.university_id)) throw forbidden();
  if (p.status !== 'pending') throw conflict('Only pending payments can be marked as not received.');
  if (!note.trim()) throw invalid('Add a note for the buyer.');
  await db.query(`update app.payments set status='failed', updated_at=now() where id=$1`, [paymentId]);
  await db.query(`insert into app.payment_events (payment_id, from_status, to_status, actor_id, note) values ($1,'pending','failed',$2,$3)`, [paymentId, actor.id, note]);
  await audit(db, { actorId: actor.id, action: 'payment.failed', entityType: 'payment', entityId: paymentId, universityId: p.university_id, details: { note } });
  await notify(db, p.buyer_id, 'payment_update', 'Seller has not received your payment', note, linkOf(p, 'buyer'));
}

/** Used when an order/booking is cancelled before payment. */
export async function failPendingPayment(db: Db, paymentId: string, actorId: string | null, note: string) {
  const r = await db.query(`update app.payments set status='failed', updated_at=now() where id=$1 and status='pending' returning id`, [paymentId]);
  if (r.rowCount) await db.query(`insert into app.payment_events (payment_id, from_status, to_status, actor_id, note) values ($1,'pending','failed',$2,$3)`, [paymentId, actorId, note]);
}

// ── Refunds ────────────────────────────────────────────────────────────

/** Record money returned to the buyer. Validates against what was paid and already refunded. */
export async function recordRefund(db: Db, actor: Actor, paymentId: string, amountSen: number, reason: string, refundRequestId: string | null = null) {
  const p = await loadPayment(db, paymentId);
  if (!Number.isSafeInteger(amountSen) || amountSen <= 0) throw invalid('Refund amount must be positive.');
  if (!['confirmed', 'disputed'].includes(p.status)) throw conflict('Only confirmed payments can be refunded.');
  if (p.refunded_sen + amountSen > p.amount_sen) throw invalid('Refund exceeds the amount paid minus earlier refunds.');
  const ref = await db.query(`insert into app.refunds (payment_id, refund_request_id, amount_sen, reason, recorded_by) values ($1,$2,$3,$4,$5) returning id`,
    [paymentId, refundRequestId, amountSen, reason, actor.id]);
  const newRefunded = p.refunded_sen + amountSen;
  const full = newRefunded === p.amount_sen;
  await db.query(`update app.payments set refunded_sen=$2, status = case when $3 then 'refunded'::app.payment_status else status end, updated_at=now() where id=$1`,
    [paymentId, newRefunded, full]);
  await db.query(`insert into app.payment_events (payment_id, from_status, to_status, amount_sen, actor_id, note) values ($1,$2,$3,$4,$5,$6)`,
    [paymentId, p.status, full ? 'refunded' : p.status, amountSen, actor.id, `Refund recorded: ${reason}`]);
  const adj = await adjustCommissionForRefund(db, paymentId, ref.rows[0].id, actor.id);
  await audit(db, { actorId: actor.id, action: 'payment.refund_recorded', entityType: 'payment', entityId: paymentId, universityId: p.university_id, details: { amountSen, commissionAdjustmentSen: adj } });
  await notify(db, p.buyer_id, 'payment_update', 'Refund recorded', `${formatRM(amountSen)} returned by the seller.`, linkOf(p, 'buyer'));
  return ref.rows[0].id as string;
}

export async function requestRefund(db: Db, actor: Actor, paymentId: string, amountSen: number, reason: string) {
  const p = await loadPayment(db, paymentId);
  if (p.buyer_id !== actor.id) throw forbidden();
  if (p.status !== 'confirmed') throw conflict('You can request a refund once the seller has confirmed your payment.');
  const pending = await db.query(`select coalesce(sum(amount_sen),0)::bigint s from app.refund_requests where payment_id=$1 and status='requested'`, [paymentId]);
  if (!Number.isSafeInteger(amountSen) || amountSen <= 0 || p.refunded_sen + pending.rows[0].s + amountSen > p.amount_sen) throw invalid('Refund request exceeds what was paid.');
  if (reason.trim().length < 5) throw invalid('Tell the seller why you want a refund.');
  const r = await db.query(`insert into app.refund_requests (payment_id, requested_by, amount_sen, reason) values ($1,$2,$3,$4) returning id`, [paymentId, actor.id, amountSen, reason.trim()]);
  await audit(db, { actorId: actor.id, action: 'refund.requested', entityType: 'refund_request', entityId: r.rows[0].id, universityId: p.university_id, details: { amountSen } });
  await notifyBusiness(db, p.business_id, 'payment_update', 'Refund requested', reason, linkOf(p, 'seller'));
  return r.rows[0].id as string;
}

export async function decideRefund(db: Db, actor: Actor, requestId: string, approve: boolean, note: string | null) {
  const r = await db.query(`select rr.*, p.business_id, p.university_id, p.buyer_id from app.refund_requests rr join app.payments p on p.id = rr.payment_id where rr.id=$1 for update of rr`, [requestId]);
  if (!r.rowCount) throw notFound();
  const rr = r.rows[0];
  if (!businessRole(actor, rr.business_id) && !can(actor, 'dispute.resolve', rr.university_id)) throw forbidden();
  if (rr.status !== 'requested') throw conflict('This request has already been decided.');
  if (!approve && !note?.trim()) throw invalid('Explain why the refund was declined.');
  await db.query(`update app.refund_requests set status=$2, decided_by=$3, decided_at=now(), decision_note=$4 where id=$1`, [requestId, approve ? 'approved' : 'rejected', actor.id, note]);
  if (approve) await recordRefund(db, actor, rr.payment_id, rr.amount_sen, rr.reason, requestId);
  else await notify(db, rr.buyer_id, 'payment_update', 'Refund request declined', note ?? undefined);
  await audit(db, { actorId: actor.id, action: approve ? 'refund.approved' : 'refund.rejected', entityType: 'refund_request', entityId: requestId, universityId: rr.university_id });
}

// ── Disputes ───────────────────────────────────────────────────────────

export async function openDispute(db: Db, actor: Actor, source: { orderId?: string; bookingId?: string }, reason: string) {
  const t = source.orderId
    ? await db.query(`select o.id, o.university_id, o.business_id, o.buyer_id, p.id as payment_id, p.status as pay_status from app.orders o join app.payments p on p.order_id=o.id where o.id=$1`, [source.orderId])
    : await db.query(`select b.id, b.university_id, b.business_id, b.buyer_id, p.id as payment_id, p.status as pay_status from app.bookings b join app.payments p on p.booking_id=b.id where b.id=$1`, [source.bookingId]);
  if (!t.rowCount) throw notFound();
  const x = t.rows[0];
  const isBuyer = x.buyer_id === actor.id, isSeller = !!businessRole(actor, x.business_id);
  if (!isBuyer && !isSeller) throw forbidden();
  if (reason.trim().length < 10) throw invalid('Describe the problem (at least 10 characters).');
  const open = await db.query(`select 1 from app.disputes where ${source.orderId ? 'order_id' : 'booking_id'}=$1 and status='open'`, [x.id]);
  if (open.rowCount) throw conflict('A dispute is already open for this transaction.');
  const d = await db.query(
    `insert into app.disputes (public_ref, university_id, opened_by, order_id, booking_id, payment_id, reason) values ($1,$2,$3,$4,$5,$6,$7) returning id, public_ref`,
    [publicRef('DP'), x.university_id, actor.id, source.orderId ?? null, source.bookingId ?? null, x.payment_id, reason.trim()]);
  if (['pending', 'confirmed'].includes(x.pay_status)) {
    await db.query(`update app.payments set status='disputed', updated_at=now() where id=$1`, [x.payment_id]);
    await db.query(`insert into app.payment_events (payment_id, from_status, to_status, actor_id, note) values ($1,$2,'disputed',$3,$4)`, [x.payment_id, x.pay_status, actor.id, `Dispute ${d.rows[0].public_ref}`]);
  }
  await audit(db, { actorId: actor.id, action: 'dispute.opened', entityType: 'dispute', entityId: d.rows[0].id, universityId: x.university_id });
  if (isBuyer) await notifyBusiness(db, x.business_id, 'dispute', `Dispute ${d.rows[0].public_ref} opened`, reason);
  else await notify(db, x.buyer_id, 'dispute', `Dispute ${d.rows[0].public_ref} opened`, reason);
  return d.rows[0] as { id: string; public_ref: string };
}

export async function resolveDispute(db: Db, actor: Actor, disputeId: string, outcome: 'resolved_buyer' | 'resolved_seller' | 'closed', note: string, refundSen = 0) {
  const r = await db.query(`select d.*, p.confirmed_at, p.buyer_id, p.business_id, p.status as pay_status from app.disputes d join app.payments p on p.id=d.payment_id where d.id=$1 for update of d`, [disputeId]);
  if (!r.rowCount) throw notFound();
  const d = r.rows[0];
  if (!can(actor, 'dispute.resolve', d.university_id)) throw forbidden();
  if (d.status !== 'open') throw conflict('This dispute is already resolved.');
  if (note.trim().length < 5) throw invalid('Write a resolution note.');
  if (d.pay_status === 'disputed') {
    const back = d.confirmed_at ? 'confirmed' : 'pending';
    await db.query(`update app.payments set status=$2, updated_at=now() where id=$1`, [d.payment_id, back]);
    await db.query(`insert into app.payment_events (payment_id, from_status, to_status, actor_id, note) values ($1,'disputed',$2,$3,$4)`, [d.payment_id, back, actor.id, `Dispute ${d.public_ref} resolved`]);
  }
  if (outcome === 'resolved_buyer' && refundSen > 0) await recordRefund(db, actor, d.payment_id, refundSen, `Dispute ${d.public_ref}: ${note}`);
  await db.query(`update app.disputes set status=$2, resolution_note=$3, resolved_by=$4, resolved_at=now() where id=$1`, [disputeId, outcome, note, actor.id]);
  await audit(db, { actorId: actor.id, action: 'dispute.resolved', entityType: 'dispute', entityId: disputeId, universityId: d.university_id, details: { outcome, refundSen } });
  await notify(db, d.buyer_id, 'dispute', `Dispute ${d.public_ref} resolved`, note);
  await notifyBusiness(db, d.business_id, 'dispute', `Dispute ${d.public_ref} resolved`, note);
}
