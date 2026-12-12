import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pool, tx } from '@/lib/db';
import { addToCart, placeOrder, transitionOrder, ORDER_TRANSITIONS, canTransition, type OrderAction } from '@/server/orders';
import { confirmPayment } from '@/server/payments';
import { actor, admin, key, makeBusiness, makeProduct, makeUser, sql, syntheticPolicy } from '../support/fixtures';

let sellerId: string, biz: Awaited<ReturnType<typeof makeBusiness>>;
beforeAll(async () => {
  sellerId = await makeUser({ name: 'Seller' });
  biz = await makeBusiness(sellerId, 'aiu', { delivery: true });
  await syntheticPolicy(500);
});
afterAll(async () => { await admin.end(); await pool().end(); });

async function buy(buyerId: string, variantId: string, qty: number, k = key()) {
  const a = await actor(buyerId);
  await tx({ userId: buyerId }, (db) => addToCart(db, a, variantId, qty));
  return tx({ userId: buyerId }, (db) => placeOrder(db, a, { businessId: biz.id, fulfilment: 'campus_pickup', pickupPointId: biz.pickupPointId, deliveryLocation: null, paymentMethod: 'cash', note: null, idempotencyKey: k }));
}

describe('checkout', () => {
  it('computes totals on the server from DB prices and reserves stock', async () => {
    const p = await makeProduct(biz.id, biz.universityId, 1250, 5);
    const buyer = await makeUser();
    const o = await buy(buyer, p.variantId, 2);
    const [order] = await sql(`select subtotal_sen, total_sen, status, commission_rate_bps from app.orders where id=$1`, [o.orderId]);
    expect(order).toMatchObject({ subtotal_sen: 2500, total_sen: 2500, status: 'pending_acceptance', commission_rate_bps: 500 });
    const [inv] = await sql(`select on_hand from app.inventory where variant_id=$1`, [p.variantId]);
    expect(inv.on_hand).toBe(3);
    const [pay] = await sql(`select status, amount_sen from app.payments where order_id=$1`, [o.orderId]);
    expect(pay).toMatchObject({ status: 'pending', amount_sen: 2500 });
  });

  it('is idempotent: the same key returns the same order', async () => {
    const p = await makeProduct(biz.id, biz.universityId, 500, 10);
    const buyer = await makeUser();
    const k = key();
    const first = await buy(buyer, p.variantId, 1, k);
    const a = await actor(buyer);
    const second = await tx({ userId: buyer }, (db) => placeOrder(db, a, { businessId: biz.id, fulfilment: 'campus_pickup', pickupPointId: biz.pickupPointId, deliveryLocation: null, paymentMethod: 'cash', note: null, idempotencyKey: k }));
    expect(second.orderId).toBe(first.orderId);
    expect(second.reused).toBe(true);
    expect((await sql(`select count(*)::int n from app.orders where buyer_id=$1`, [buyer]))[0].n).toBe(1);
  });

  it('never oversells under 30 concurrent checkouts for 10 units', async () => {
    const p = await makeProduct(biz.id, biz.universityId, 300, 10);
    const buyers = await Promise.all(Array.from({ length: 30 }, () => makeUser()));
    for (const b of buyers) { const a = await actor(b); await tx({ userId: b }, (db) => addToCart(db, a, p.variantId, 1)); }
    const results = await Promise.allSettled(buyers.map(async (b) => {
      const a = await actor(b);
      return tx({ userId: b }, (db) => placeOrder(db, a, { businessId: biz.id, fulfilment: 'campus_pickup', pickupPointId: biz.pickupPointId, deliveryLocation: null, paymentMethod: 'cash', note: null, idempotencyKey: key() }));
    }));
    const ok = results.filter((r) => r.status === 'fulfilled').length;
    const failed = results.filter((r) => r.status === 'rejected');
    expect(ok).toBe(10);
    expect(failed.length).toBe(20);
    for (const f of failed) expect(String((f as PromiseRejectedResult).reason.message)).toMatch(/limited stock/i);
    expect((await sql(`select on_hand from app.inventory where variant_id=$1`, [p.variantId]))[0].on_hand).toBe(0);
  });

  it('rejects buyers without a verified affiliation to that university', async () => {
    const p = await makeProduct(biz.id, biz.universityId, 300, 3);
    const outsider = await makeUser({ verifiedAt: 'um' });
    const a = await actor(outsider);
    await expect(tx({ userId: outsider }, (db) => addToCart(db, a, p.variantId, 1))).rejects.toThrow(/verified student affiliation/);
  });

  it('rejects a seller buying from their own business', async () => {
    const p = await makeProduct(biz.id, biz.universityId, 300, 3);
    const a = await actor(sellerId);
    await expect(tx({ userId: sellerId }, (db) => addToCart(db, a, p.variantId, 1))).rejects.toThrow(/own business/);
  });
});

describe('order state machine', () => {
  it('runs accept → prepare → ready → complete and creates exactly one commission record after payment', async () => {
    const p = await makeProduct(biz.id, biz.universityId, 999, 3);
    const buyer = await makeUser();
    const o = await buy(buyer, p.variantId, 1);
    const seller = await actor(sellerId);
    for (const step of ['accept', 'start_preparing', 'mark_ready', 'complete'] as OrderAction[]) {
      await tx({ userId: sellerId }, (db) => transitionOrder(db, seller, o.orderId, step));
    }
    expect((await sql(`select count(*)::int n from app.commission_records where order_id=$1`, [o.orderId]))[0].n).toBe(0); // not paid yet
    const pay = (await sql(`select id from app.payments where order_id=$1`, [o.orderId]))[0].id;
    expect(await tx({ userId: sellerId }, (db) => confirmPayment(db, seller, pay))).toBe('confirmed');
    expect(await tx({ userId: sellerId }, (db) => confirmPayment(db, seller, pay))).toBe('already_confirmed');
    const recs = await sql(`select commission_sen, eligible_sen, seller_net_sen from app.commission_records where order_id=$1`, [o.orderId]);
    expect(recs).toEqual([{ commission_sen: 50, eligible_sen: 999, seller_net_sen: 949 }]); // 49.95 → 50 (half up)
    const events = await sql(`select to_status from app.order_events where order_id=$1 order by id`, [o.orderId]);
    expect(events.map((e) => e.to_status)).toEqual(['pending_acceptance', 'accepted', 'preparing', 'ready_for_pickup', 'completed']);
  });

  it('blocks the buyer from accepting their own order and from skipping states', async () => {
    const p = await makeProduct(biz.id, biz.universityId, 400, 3);
    const buyer = await makeUser();
    const o = await buy(buyer, p.variantId, 1);
    const b = await actor(buyer);
    await expect(tx({ userId: buyer }, (db) => transitionOrder(db, b, o.orderId, 'accept'))).rejects.toThrow();
    const s = await actor(sellerId);
    await expect(tx({ userId: sellerId }, (db) => transitionOrder(db, s, o.orderId, 'complete'))).rejects.toThrow(/can’t be changed/);
  });

  it('releases stock and fails the pending payment when the buyer cancels', async () => {
    const p = await makeProduct(biz.id, biz.universityId, 400, 3);
    const buyer = await makeUser();
    const o = await buy(buyer, p.variantId, 2);
    const b = await actor(buyer);
    await tx({ userId: buyer }, (db) => transitionOrder(db, b, o.orderId, 'cancel', 'Changed my mind'));
    expect((await sql(`select on_hand from app.inventory where variant_id=$1`, [p.variantId]))[0].on_hand).toBe(3);
    expect((await sql(`select status from app.payments where order_id=$1`, [o.orderId]))[0].status).toBe('failed');
  });

  it('a stranger cannot see or change the order (server check + RLS)', async () => {
    const p = await makeProduct(biz.id, biz.universityId, 400, 3);
    const buyer = await makeUser();
    const o = await buy(buyer, p.variantId, 1);
    const stranger = await makeUser();
    const s = await actor(stranger);
    await expect(tx({ userId: stranger }, (db) => transitionOrder(db, s, o.orderId, 'cancel', 'x'))).rejects.toThrow(/not found/i);
    const visible = await tx({ userId: stranger }, (db) => db.query(`select id from app.orders where id=$1`, [o.orderId]));
    expect(visible.rowCount).toBe(0);
  });

  it('transition table: every (action, from, role) outside the table is refused', () => {
    const statuses = ['pending_acceptance', 'accepted', 'preparing', 'ready_for_pickup', 'out_for_delivery', 'completed', 'rejected', 'cancelled', 'expired'] as const;
    const roles = ['buyer', 'seller', 'system', 'admin'] as const;
    let allowed = 0;
    for (const action of Object.keys(ORDER_TRANSITIONS) as OrderAction[])
      for (const from of statuses) for (const role of roles) for (const ful of ['campus_pickup', 'seller_delivery']) {
        const ok = canTransition(action, from, role, ful);
        if (['completed', 'rejected', 'cancelled', 'expired'].includes(from)) expect(ok).toBe(false); // terminal
        if (ok) allowed++;
      }
    expect(allowed).toBeGreaterThan(10);
    expect(canTransition('cancel', 'preparing', 'buyer', 'campus_pickup')).toBe(false);
    expect(canTransition('cancel', 'preparing', 'seller', 'campus_pickup')).toBe(true);
    expect(canTransition('mark_ready', 'preparing', 'seller', 'seller_delivery')).toBe(false);
  });
});
