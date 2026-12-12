import 'server-only';
import type { Db } from '@/lib/db';
import { isPgError } from '@/lib/db';
import { publicRef } from '@/lib/crypto';
import { AppError, conflict, forbidden, invalid, notFound } from '@/lib/errors';
import type { Actor } from './actor';
import { assertCanTransact, businessRole, can } from './actor';
import { audit } from './audit';
import { activePolicy, evaluateCommission } from './commission';
import { notify, notifyBusiness } from './notify';
import { failPendingPayment } from './payments';

export type OrderStatus = 'pending_acceptance' | 'accepted' | 'preparing' | 'ready_for_pickup' | 'out_for_delivery' | 'completed' | 'rejected' | 'cancelled' | 'expired';
export type OrderAction = 'accept' | 'reject' | 'start_preparing' | 'mark_ready' | 'out_for_delivery' | 'complete' | 'confirm_received' | 'cancel' | 'expire';
type Role = 'buyer' | 'seller' | 'system' | 'admin';

/** The order state machine. Anything not listed here is rejected. */
export const ORDER_TRANSITIONS: Record<OrderAction, { from: OrderStatus[]; to: OrderStatus; roles: Role[]; needsReason?: boolean; fulfilment?: 'campus_pickup' | 'seller_delivery' }> = {
  accept: { from: ['pending_acceptance'], to: 'accepted', roles: ['seller'] },
  reject: { from: ['pending_acceptance'], to: 'rejected', roles: ['seller'], needsReason: true },
  start_preparing: { from: ['accepted'], to: 'preparing', roles: ['seller'] },
  mark_ready: { from: ['preparing'], to: 'ready_for_pickup', roles: ['seller'], fulfilment: 'campus_pickup' },
  out_for_delivery: { from: ['preparing'], to: 'out_for_delivery', roles: ['seller'], fulfilment: 'seller_delivery' },
  complete: { from: ['ready_for_pickup', 'out_for_delivery'], to: 'completed', roles: ['seller', 'admin'] },
  confirm_received: { from: ['ready_for_pickup', 'out_for_delivery'], to: 'completed', roles: ['buyer'] },
  cancel: { from: ['pending_acceptance', 'accepted'], to: 'cancelled', roles: ['buyer', 'seller', 'admin'], needsReason: true },
  expire: { from: ['pending_acceptance'], to: 'expired', roles: ['system'] },
};
// Sellers (and admins) may also cancel while preparing; buyers may not.
const SELLER_EXTRA_CANCEL: OrderStatus[] = ['preparing'];

export function canTransition(action: OrderAction, from: OrderStatus, role: Role, fulfilment: string): boolean {
  const t = ORDER_TRANSITIONS[action];
  if (!t || !t.roles.includes(role)) return false;
  if (t.fulfilment && t.fulfilment !== fulfilment) return false;
  if (t.from.includes(from)) return true;
  return action === 'cancel' && (role === 'seller' || role === 'admin') && SELLER_EXTRA_CANCEL.includes(from);
}

// ── Cart ───────────────────────────────────────────────────────────────

async function sellableVariant(db: Db, variantId: string) {
  const r = await db.query(
    `select v.id, v.price_sen, v.is_active, l.id as listing_id, l.status as listing_status, l.type, l.university_id, l.business_id,
            b.status as business_status, i.on_hand
       from app.product_variants v join app.listings l on l.id = v.listing_id
       join app.seller_businesses b on b.id = l.business_id
       left join app.inventory i on i.variant_id = v.id
      where v.id = $1`, [variantId]);
  if (!r.rowCount) throw notFound('That item is no longer available.');
  const v = r.rows[0];
  if (!v.is_active || v.listing_status !== 'active' || v.business_status !== 'approved' || v.type !== 'product') throw invalid('That item is not available right now.');
  return v;
}

async function assertNotBlocked(db: Db, userId: string, businessId: string) {
  const r = await db.query(
    `select 1 from app.blocks bl join app.business_members bm on bm.business_id = $2
      where (bl.blocker_id = bm.user_id and bl.blocked_id = $1) or (bl.blocker_id = $1 and bl.blocked_id = bm.user_id) limit 1`, [userId, businessId]);
  if (r.rowCount) throw forbidden('You can’t transact with this seller.');
}

export async function addToCart(db: Db, actor: Actor, variantId: string, quantity: number) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) throw invalid('Quantity must be 1–20.');
  const v = await sellableVariant(db, variantId);
  assertCanTransact(actor, v.university_id);
  if (businessRole(actor, v.business_id)) throw invalid('You can’t buy from your own business.');
  await assertNotBlocked(db, actor.id, v.business_id);
  const cart = await db.query(
    `insert into app.carts (user_id, business_id) values ($1,$2) on conflict (user_id, business_id) do update set updated_at = now() returning id`,
    [actor.id, v.business_id]);
  await db.query(
    `insert into app.cart_items (cart_id, variant_id, quantity) values ($1,$2,$3)
     on conflict (cart_id, variant_id) do update set quantity = least(app.cart_items.quantity + excluded.quantity, 20)`,
    [cart.rows[0].id, variantId, quantity]);
}

export async function setCartQuantity(db: Db, actor: Actor, variantId: string, quantity: number) {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 20) throw invalid('Quantity must be 0–20.');
  if (quantity === 0) {
    await db.query(`delete from app.cart_items ci using app.carts c where c.id = ci.cart_id and c.user_id = $1 and ci.variant_id = $2`, [actor.id, variantId]);
  } else {
    await db.query(`update app.cart_items ci set quantity=$3 from app.carts c where c.id = ci.cart_id and c.user_id = $1 and ci.variant_id = $2`, [actor.id, variantId, quantity]);
  }
  await db.query(`delete from app.carts c where c.user_id=$1 and not exists (select 1 from app.cart_items ci where ci.cart_id = c.id)`, [actor.id]);
}

export async function getCarts(db: Db, userId: string) {
  const r = await db.query(
    `select c.id as cart_id, b.id as business_id, b.name as business_name, b.slug as business_slug, u.slug as university_slug,
            b.offers_pickup, b.offers_delivery, b.delivery_fee_sen, b.delivery_note, b.accepts_cash, b.accepts_duitnow,
            (b.duitnow_qr_media_id is not null) as has_qr, b.status as business_status,
            ci.variant_id, ci.quantity, v.name as variant_name, v.price_sen, v.is_active, l.title, l.slug as listing_slug, l.status as listing_status,
            coalesce(i.on_hand, 0) as on_hand
       from app.carts c join app.cart_items ci on ci.cart_id = c.id
       join app.product_variants v on v.id = ci.variant_id join app.listings l on l.id = v.listing_id
       join app.seller_businesses b on b.id = c.business_id join app.universities u on u.id = b.university_id
       left join app.inventory i on i.variant_id = v.id
      where c.user_id = $1 order by c.updated_at desc, l.title`, [userId]);
  const carts = new Map<string, { cartId: string; business: Record<string, unknown>; lines: Record<string, unknown>[]; subtotalSen: number }>();
  for (const row of r.rows) {
    if (!carts.has(row.business_id)) carts.set(row.business_id, { cartId: row.cart_id, business: row, lines: [], subtotalSen: 0 });
    const c = carts.get(row.business_id)!;
    const available = row.is_active && row.listing_status === 'active' && row.business_status === 'approved';
    c.lines.push({ ...row, available, lineTotalSen: row.price_sen * row.quantity });
    if (available) c.subtotalSen += row.price_sen * row.quantity;
  }
  return [...carts.values()];
}

// ── Checkout ───────────────────────────────────────────────────────────

export interface CheckoutInput {
  businessId: string;
  fulfilment: 'campus_pickup' | 'seller_delivery';
  pickupPointId: string | null;
  deliveryLocation: string | null;
  paymentMethod: 'cash' | 'duitnow_qr_direct';
  note: string | null;
  idempotencyKey: string;
}

/**
 * Place an order from the buyer's cart for one business, in one transaction:
 * idempotency → lock & reserve stock (conditional decrement) → price from DB → order, items, payment, events.
 * Any stock shortfall rolls back everything.
 */
export async function placeOrder(db: Db, actor: Actor, input: CheckoutInput): Promise<{ orderId: string; publicRef: string; reused: boolean }> {
  if (!/^[A-Za-z0-9_-]{16,100}$/.test(input.idempotencyKey)) throw invalid('Invalid checkout token. Reload the page.');
  // Serialise concurrent submissions of the same checkout.
  await db.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`checkout:${actor.id}:${input.idempotencyKey}`]);
  const prior = await db.query(`select o.id, o.public_ref from app.idempotency_keys k join app.orders o on o.id = k.result_id where k.user_id=$1 and k.scope='checkout' and k.key=$2`, [actor.id, input.idempotencyKey]);
  if (prior.rowCount) return { orderId: prior.rows[0].id, publicRef: prior.rows[0].public_ref, reused: true };

  const b = await db.query(`select * from app.seller_businesses where id=$1`, [input.businessId]);
  if (!b.rowCount) throw notFound('Seller not found.');
  const biz = b.rows[0];
  assertCanTransact(actor, biz.university_id);
  if (businessRole(actor, biz.id)) throw invalid('You can’t buy from your own business.');
  if (biz.status !== 'approved') throw invalid('This seller is not accepting orders right now.');
  await assertNotBlocked(db, actor.id, biz.id);

  if (input.fulfilment === 'campus_pickup') {
    if (!biz.offers_pickup) throw invalid('This seller does not offer pickup.');
    const pp = await db.query(`select 1 from app.business_pickup_points where id=$1 and business_id=$2 and is_active`, [input.pickupPointId, biz.id]);
    if (!pp.rowCount) throw invalid('Choose a pickup point.');
  } else {
    if (!biz.offers_delivery) throw invalid('This seller does not deliver.');
    if (!input.deliveryLocation || input.deliveryLocation.trim().length < 3) throw invalid('Enter where on campus to deliver.');
  }
  if (input.paymentMethod === 'cash' && !biz.accepts_cash) throw invalid('This seller does not accept cash.');
  if (input.paymentMethod === 'duitnow_qr_direct' && !(biz.accepts_duitnow && biz.duitnow_qr_media_id)) throw invalid('This seller does not accept DuitNow QR.');

  const lines = await db.query(
    `select ci.variant_id, ci.quantity, v.name as variant_name, v.price_sen, v.is_active, l.id as listing_id, l.title, l.status as listing_status, l.category_id
       from app.carts c join app.cart_items ci on ci.cart_id = c.id
       join app.product_variants v on v.id = ci.variant_id join app.listings l on l.id = v.listing_id
      where c.user_id = $1 and c.business_id = $2 order by ci.variant_id`, [actor.id, biz.id]);
  if (!lines.rowCount) throw invalid('Your cart for this seller is empty.');
  for (const l of lines.rows) if (!l.is_active || l.listing_status !== 'active') throw invalid(`“${l.title}” is no longer available. Remove it to continue.`);

  // Reserve stock: lock rows in a stable order, then conditional decrement.
  await db.query(`select variant_id from app.inventory where variant_id = any($1::uuid[]) order by variant_id for update`, [lines.rows.map((l) => l.variant_id)]);
  for (const l of lines.rows) {
    const u = await db.query(`update app.inventory set on_hand = on_hand - $2, updated_at = now() where variant_id = $1 and on_hand >= $2`, [l.variant_id, l.quantity]);
    if (!u.rowCount) throw new AppError('insufficient_stock', `Only limited stock left for “${l.title} (${l.variant_name})”. Reduce the quantity and try again.`, 409);
  }

  const subtotal = lines.rows.reduce((a, l) => a + l.price_sen * l.quantity, 0);
  const deliveryFee = input.fulfilment === 'seller_delivery' ? biz.delivery_fee_sen : 0;
  const total = subtotal + deliveryFee;
  const categories = [...new Set(lines.rows.map((l) => l.category_id))];
  const policy = await activePolicy(db, biz.university_id, categories.length === 1 ? categories[0] : null);
  const hours = Number((await db.query(`select value from app.app_settings where key='order_accept_window_hours'`)).rows[0]?.value ?? 12);

  const o = await db.query(
    `insert into app.orders (public_ref, university_id, business_id, buyer_id, fulfilment, pickup_point_id, subtotal_sen, discount_sen, delivery_fee_sen,
        total_sen, buyer_note, commission_policy_id, commission_rate_bps, accept_by)
     values ($1,$2,$3,$4,$5,$6,$7,0,$8,$9,$10,$11,$12, now() + make_interval(hours => $13)) returning id, public_ref`,
    [publicRef('UH'), biz.university_id, biz.id, actor.id, input.fulfilment, input.fulfilment === 'campus_pickup' ? input.pickupPointId : null,
     subtotal, deliveryFee, total, input.note?.trim() || null, policy?.id ?? null, policy?.rate_bps ?? null, hours]);
  const orderId = o.rows[0].id as string;
  for (const l of lines.rows) {
    await db.query(
      `insert into app.order_items (order_id, listing_id, variant_id, title_snapshot, variant_snapshot, unit_price_sen, quantity, line_total_sen)
       values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [orderId, l.listing_id, l.variant_id, l.title, l.variant_name, l.price_sen, l.quantity, l.price_sen * l.quantity]);
    await db.query(`insert into app.stock_adjustments (variant_id, delta, reason, order_id, actor_id) values ($1,$2,'order_reserved',$3,$4)`, [l.variant_id, -l.quantity, orderId, actor.id]);
  }
  if (input.fulfilment === 'seller_delivery') await db.query(`insert into app.order_deliveries (order_id, location_text) values ($1,$2)`, [orderId, input.deliveryLocation!.trim()]);
  await db.query(`insert into app.payments (order_id, university_id, business_id, buyer_id, method, amount_sen) values ($1,$2,$3,$4,$5,$6)`,
    [orderId, biz.university_id, biz.id, actor.id, input.paymentMethod, total]);
  await db.query(`insert into app.order_events (order_id, from_status, to_status, actor_id, actor_role) values ($1,null,'pending_acceptance',$2,'buyer')`, [orderId, actor.id]);
  await db.query(`insert into app.idempotency_keys (user_id, scope, key, result_id) values ($1,'checkout',$2,$3)`, [actor.id, input.idempotencyKey, orderId]);
  await db.query(`delete from app.carts where user_id=$1 and business_id=$2`, [actor.id, biz.id]);
  await audit(db, { actorId: actor.id, action: 'order.placed', entityType: 'order', entityId: orderId, universityId: biz.university_id, details: { totalSen: total } });
  await notifyBusiness(db, biz.id, 'order_new', `New order ${o.rows[0].public_ref}`, `${lines.rowCount} item(s). Accept it within ${hours} hours.`, `/studio/orders/${orderId}`);
  return { orderId, publicRef: o.rows[0].public_ref, reused: false };
}

// ── Transitions ────────────────────────────────────────────────────────

function roleFor(actor: Actor | null, order: { buyer_id: string; business_id: string; university_id: string }, preferSeller: boolean): Role | null {
  if (!actor) return 'system';
  const isBuyer = order.buyer_id === actor.id;
  const isSeller = !!businessRole(actor, order.business_id);
  if (isSeller && (preferSeller || !isBuyer)) return 'seller';
  if (isBuyer) return 'buyer';
  if (can(actor, 'order.oversee', order.university_id) && can(actor, 'dispute.resolve', order.university_id)) return 'admin';
  return null;
}

export async function transitionOrder(db: Db, actor: Actor | null, orderId: string, action: OrderAction, reason: string | null = null) {
  const r = await db.query(`select * from app.orders where id=$1 for update`, [orderId]);
  if (!r.rowCount) throw notFound('Order not found.');
  const order = r.rows[0];
  const t = ORDER_TRANSITIONS[action];
  if (!t) throw invalid('Unknown action.');
  const role = roleFor(actor, order, t.roles.includes('seller'));
  if (!role) throw forbidden();
  if (!canTransition(action, order.status, role, order.fulfilment)) throw conflict(`This order can’t be changed that way (it is ${order.status.replace(/_/g, ' ')}).`);
  if (t.needsReason && role !== 'system' && !reason?.trim()) throw invalid('Give a short reason.');

  await db.query(`update app.orders set status=$2::app.order_status, completed_at = case when $2::text='completed' then now() else completed_at end, updated_at=now() where id=$1`, [orderId, t.to]);
  await db.query(`insert into app.order_events (order_id, from_status, to_status, actor_id, actor_role, reason) values ($1,$2,$3,$4,$5,$6)`,
    [orderId, order.status, t.to, actor?.id ?? null, role, reason]);

  if (['rejected', 'cancelled', 'expired'].includes(t.to)) {
    const items = await db.query(`select variant_id, quantity from app.order_items where order_id=$1 and variant_id is not null order by variant_id`, [orderId]);
    for (const it of items.rows) {
      await db.query(`update app.inventory set on_hand = on_hand + $2, updated_at=now() where variant_id=$1`, [it.variant_id, it.quantity]);
      await db.query(`insert into app.stock_adjustments (variant_id, delta, reason, order_id, actor_id) values ($1,$2,'order_released',$3,$4)`, [it.variant_id, it.quantity, orderId, actor?.id ?? null]);
    }
    const p = await db.query(`select id from app.payments where order_id=$1`, [orderId]);
    await failPendingPayment(db, p.rows[0].id, actor?.id ?? null, `Order ${t.to}`);
  }
  if (t.to === 'completed') await evaluateCommission(db, { orderId });

  await audit(db, { actorId: actor?.id ?? null, action: `order.${action}`, entityType: 'order', entityId: orderId, universityId: order.university_id, details: { from: order.status, to: t.to, reason } });
  const label = t.to.replace(/_/g, ' ');
  if (role !== 'buyer') await notify(db, order.buyer_id, 'order_update', `Order ${order.public_ref}: ${label}`, reason ?? undefined, `/account/orders/${orderId}`);
  if (role !== 'seller') await notifyBusiness(db, order.business_id, 'order_update', `Order ${order.public_ref}: ${label}`, reason ?? undefined, `/studio/orders/${orderId}`);
  return t.to;
}

/** Scheduled job: expire orders not accepted in time. */
export async function expireStaleOrders(db: Db) {
  const r = await db.query(`select id from app.orders where status='pending_acceptance' and accept_by < now() order by accept_by limit 200`);
  for (const o of r.rows) await transitionOrder(db, null, o.id, 'expire', 'Not accepted in time');
  return r.rowCount ?? 0;
}

export { isPgError };
