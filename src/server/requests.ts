import 'server-only';
import type { Db } from '@/lib/db';
import { publicRef } from '@/lib/crypto';
import { conflict, forbidden, invalid, notFound } from '@/lib/errors';
import { formatRM } from '@/lib/money';
import type { Actor } from './actor';
import { assertCanTransact, businessRole } from './actor';
import { audit } from './audit';
import { activePolicy } from './commission';
import { notify, notifyBusiness } from './notify';

/** Request → quote → accept → order. The accepted quote becomes an order that starts as 'accepted'. */
export async function createRequest(db: Db, actor: Actor, listingId: string, details: string, neededBy: string | null) {
  const l = await db.query(
    `select l.id, l.title, l.type, l.status, l.university_id, l.business_id, b.status as business_status
       from app.listings l join app.seller_businesses b on b.id = l.business_id where l.id=$1`, [listingId]);
  if (!l.rowCount) throw notFound();
  const x = l.rows[0];
  if (x.type !== 'service_request' || x.status !== 'active' || x.business_status !== 'approved') throw invalid('This service is not accepting requests.');
  assertCanTransact(actor, x.university_id);
  if (businessRole(actor, x.business_id)) throw invalid('You can’t request your own service.');
  if (details.trim().length < 10) throw invalid('Describe what you need (at least 10 characters).');
  if (neededBy && !/^\d{4}-\d{2}-\d{2}$/.test(neededBy)) throw invalid('Enter a valid date.');
  const r = await db.query(
    `insert into app.service_requests (public_ref, listing_id, business_id, university_id, buyer_id, details, needed_by) values ($1,$2,$3,$4,$5,$6,$7) returning id, public_ref`,
    [publicRef('RQ'), listingId, x.business_id, x.university_id, actor.id, details.trim(), neededBy]);
  await audit(db, { actorId: actor.id, action: 'request.created', entityType: 'service_request', entityId: r.rows[0].id, universityId: x.university_id });
  await notifyBusiness(db, x.business_id, 'request_update', `New request ${r.rows[0].public_ref}`, `${x.title}: ${details.slice(0, 140)}`, `/studio/requests/${r.rows[0].id}`);
  return r.rows[0] as { id: string; public_ref: string };
}

async function loadRequest(db: Db, id: string) {
  const r = await db.query(`select sr.*, l.title, l.category_id from app.service_requests sr join app.listings l on l.id = sr.listing_id where sr.id=$1 for update of sr`, [id]);
  if (!r.rowCount) throw notFound('Request not found.');
  return r.rows[0];
}

export async function quoteRequest(db: Db, actor: Actor, id: string, quoteSen: number, note: string | null) {
  const sr = await loadRequest(db, id);
  if (!businessRole(actor, sr.business_id)) throw forbidden();
  if (!['open', 'quoted'].includes(sr.status)) throw conflict('This request is closed.');
  if (!Number.isSafeInteger(quoteSen) || quoteSen <= 0) throw invalid('Enter a price.');
  await db.query(`update app.service_requests set status='quoted', quote_sen=$2, quote_note=$3, quoted_at=now() where id=$1`, [id, quoteSen, note?.trim() || null]);
  await audit(db, { actorId: actor.id, action: 'request.quoted', entityType: 'service_request', entityId: id, universityId: sr.university_id, details: { quoteSen } });
  await notify(db, sr.buyer_id, 'request_update', `Quote for ${sr.public_ref}: ${formatRM(quoteSen)}`, note ?? undefined, `/account/requests/${id}`);
}

export async function closeRequest(db: Db, actor: Actor, id: string, how: 'declined' | 'withdrawn', reason: string | null) {
  const sr = await loadRequest(db, id);
  if (how === 'declined' && !businessRole(actor, sr.business_id)) throw forbidden();
  if (how === 'withdrawn' && sr.buyer_id !== actor.id) throw forbidden();
  if (!['open', 'quoted'].includes(sr.status)) throw conflict('This request is already closed.');
  await db.query(`update app.service_requests set status=$2, decided_at=now() where id=$1`, [id, how]);
  await audit(db, { actorId: actor.id, action: `request.${how}`, entityType: 'service_request', entityId: id, universityId: sr.university_id, details: { reason } });
  if (how === 'declined') await notify(db, sr.buyer_id, 'request_update', `Request ${sr.public_ref} declined`, reason ?? undefined, `/account/requests/${id}`);
  else await notifyBusiness(db, sr.business_id, 'request_update', `Request ${sr.public_ref} withdrawn`, reason ?? undefined, `/studio/requests/${id}`);
}

export async function acceptQuote(
  db: Db, actor: Actor, id: string,
  opts: { fulfilment: 'campus_pickup' | 'seller_delivery'; pickupPointId: string | null; deliveryLocation: string | null; paymentMethod: 'cash' | 'duitnow_qr_direct' },
) {
  const sr = await loadRequest(db, id);
  if (sr.buyer_id !== actor.id) throw forbidden();
  if (sr.status !== 'quoted') throw conflict('There is no open quote to accept.');
  assertCanTransact(actor, sr.university_id);
  const b = (await db.query(`select * from app.seller_businesses where id=$1`, [sr.business_id])).rows[0];
  if (b.status !== 'approved') throw invalid('This seller is not taking orders right now.');
  if (opts.fulfilment === 'campus_pickup') {
    if (!b.offers_pickup) throw invalid('This seller does not offer pickup.');
    const pp = await db.query(`select 1 from app.business_pickup_points where id=$1 and business_id=$2 and is_active`, [opts.pickupPointId, b.id]);
    if (!pp.rowCount) throw invalid('Choose a pickup point.');
  } else {
    if (!b.offers_delivery) throw invalid('This seller does not deliver.');
    if (!opts.deliveryLocation || opts.deliveryLocation.trim().length < 3) throw invalid('Enter a delivery location.');
  }
  if (opts.paymentMethod === 'cash' && !b.accepts_cash) throw invalid('This seller does not accept cash.');
  if (opts.paymentMethod === 'duitnow_qr_direct' && !(b.accepts_duitnow && b.duitnow_qr_media_id)) throw invalid('This seller does not accept DuitNow QR.');
  const fee = opts.fulfilment === 'seller_delivery' ? b.delivery_fee_sen : 0;
  const total = sr.quote_sen + fee;
  const policy = await activePolicy(db, sr.university_id, sr.category_id);
  const o = await db.query(
    `insert into app.orders (public_ref, university_id, business_id, buyer_id, service_request_id, status, fulfilment, pickup_point_id, subtotal_sen, delivery_fee_sen, total_sen,
        commission_policy_id, commission_rate_bps, accept_by)
     values ($1,$2,$3,$4,$5,'accepted',$6,$7,$8,$9,$10,$11,$12, now()) returning id, public_ref`,
    [publicRef('UH'), sr.university_id, sr.business_id, actor.id, id, opts.fulfilment, opts.fulfilment === 'campus_pickup' ? opts.pickupPointId : null,
     sr.quote_sen, fee, total, policy?.id ?? null, policy?.rate_bps ?? null]);
  const orderId = o.rows[0].id;
  await db.query(`insert into app.order_items (order_id, listing_id, title_snapshot, variant_snapshot, unit_price_sen, quantity, line_total_sen) values ($1,$2,$3,'Custom request',$4,1,$4)`,
    [orderId, sr.listing_id, sr.title, sr.quote_sen]);
  if (opts.fulfilment === 'seller_delivery') await db.query(`insert into app.order_deliveries (order_id, location_text) values ($1,$2)`, [orderId, opts.deliveryLocation!.trim()]);
  await db.query(`insert into app.payments (order_id, university_id, business_id, buyer_id, method, amount_sen) values ($1,$2,$3,$4,$5,$6)`, [orderId, sr.university_id, sr.business_id, actor.id, opts.paymentMethod, total]);
  await db.query(`insert into app.order_events (order_id, from_status, to_status, actor_id, actor_role, reason) values ($1,null,'accepted',$2,'buyer','Quote accepted')`, [orderId, actor.id]);
  await db.query(`update app.service_requests set status='accepted', decided_at=now() where id=$1`, [id]);
  await audit(db, { actorId: actor.id, action: 'request.accepted', entityType: 'service_request', entityId: id, universityId: sr.university_id, details: { orderId } });
  await notifyBusiness(db, sr.business_id, 'order_new', `Quote accepted — order ${o.rows[0].public_ref}`, sr.title, `/studio/orders/${orderId}`);
  return { orderId, publicRef: o.rows[0].public_ref as string };
}
