import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pool, tx } from '@/lib/db';
import { addToCart, placeOrder, transitionOrder } from '@/server/orders';
import { confirmPayment, decideRefund, openDispute, recordRefund, requestRefund, resolveDispute, submitEvidence } from '@/server/payments';
import { createPolicy, outstandingFor, reconcile, reviewSettlement, submitSettlement } from '@/server/commission';
import { actor, admin, grant, key, makeBusiness, makeProduct, makeUser, sql, syntheticPolicy } from '../support/fixtures';

let sellerId: string, adminId: string, biz: Awaited<ReturnType<typeof makeBusiness>>;
beforeAll(async () => {
  sellerId = await makeUser();
  adminId = await makeUser({ verifiedAt: null });
  await grant(adminId, 'platform_admin', null);
  biz = await makeBusiness(sellerId, 'aiu', { duitnow: true });
  await syntheticPolicy(500);
});
afterAll(async () => { await admin.end(); await pool().end(); });

/** Place, accept, complete an order of `price` via DuitNow; returns ids. */
async function completedOrder(price: number, confirm = true) {
  const p = await makeProduct(biz.id, biz.universityId, price, 5);
  const buyer = await makeUser();
  const b = await actor(buyer);
  await tx({ userId: buyer }, (db) => addToCart(db, b, p.variantId, 1));
  const o = await tx({ userId: buyer }, (db) => placeOrder(db, b, { businessId: biz.id, fulfilment: 'campus_pickup', pickupPointId: biz.pickupPointId, deliveryLocation: null, paymentMethod: 'duitnow_qr_direct', note: null, idempotencyKey: key() }));
  const s = await actor(sellerId);
  for (const step of ['accept', 'start_preparing', 'mark_ready', 'complete'] as const) await tx({ userId: sellerId }, (db) => transitionOrder(db, s, o.orderId, step));
  const paymentId = (await sql(`select id from app.payments where order_id=$1`, [o.orderId]))[0].id;
  if (confirm) await tx({ userId: sellerId }, (db) => confirmPayment(db, s, paymentId));
  return { orderId: o.orderId, paymentId, buyer };
}

describe('manual payment confirmation', () => {
  it('evidence does not confirm a payment; the buyer cannot confirm their own', async () => {
    const { paymentId, buyer } = await completedOrder(2000, false);
    const b = await actor(buyer);
    await tx({ userId: buyer }, (db) => submitEvidence(db, b, paymentId, 'DuitNow ref 123456', null));
    expect((await sql(`select status from app.payments where id=$1`, [paymentId]))[0].status).toBe('pending');
    await expect(tx({ userId: buyer }, (db) => confirmPayment(db, b, paymentId))).rejects.toThrow(/Only the seller/);
  });

  it('concurrent duplicate confirmations produce one confirmation and one commission record', async () => {
    const { paymentId, orderId } = await completedOrder(1500, false);
    const s = await actor(sellerId);
    const res = await Promise.allSettled(Array.from({ length: 5 }, () => tx({ userId: sellerId }, (db) => confirmPayment(db, s, paymentId))));
    const values = res.filter((r) => r.status === 'fulfilled').map((r) => (r as PromiseFulfilledResult<string>).value);
    expect(values.filter((v) => v === 'confirmed').length).toBe(1);
    expect((await sql(`select count(*)::int n from app.commission_records where order_id=$1`, [orderId]))[0].n).toBe(1);
    expect((await sql(`select count(*)::int n from app.payment_events where payment_id=$1 and to_status='confirmed'`, [paymentId]))[0].n).toBe(1);
  });
});

describe('refunds and commission adjustments', () => {
  it('partial then full refund: payment status, adjustments and limits', async () => {
    const { paymentId, orderId, buyer } = await completedOrder(2000);
    const rec = (await sql(`select id, commission_sen from app.commission_records where order_id=$1`, [orderId]))[0];
    expect(rec.commission_sen).toBe(100);
    const s = await actor(sellerId);
    // buyer requests 5.00, seller approves
    const b = await actor(buyer);
    const rr = await tx({ userId: buyer }, (db) => requestRefund(db, b, paymentId, 500, 'One brownie was missing'));
    await tx({ userId: sellerId }, (db) => decideRefund(db, s, rr, true, null));
    let pay = (await sql(`select status, refunded_sen from app.payments where id=$1`, [paymentId]))[0];
    expect(pay).toEqual({ status: 'confirmed', refunded_sen: 500 });
    // commission on 15.00 @5% = 75 → adjustment −25
    expect((await sql(`select amount_sen from app.commission_adjustments where commission_record_id=$1`, [rec.id])).map((r) => r.amount_sen)).toEqual([-25]);
    // over-refund rejected
    await expect(tx({ userId: sellerId }, (db) => recordRefund(db, s, paymentId, 1501, 'too much'))).rejects.toThrow(/exceeds/);
    // full remaining refund
    await tx({ userId: sellerId }, (db) => recordRefund(db, s, paymentId, 1500, 'Order unsatisfactory'));
    pay = (await sql(`select status, refunded_sen from app.payments where id=$1`, [paymentId]))[0];
    expect(pay).toEqual({ status: 'refunded', refunded_sen: 2000 });
    const total = (await sql(`select sum(amount_sen)::int s from app.commission_adjustments where commission_record_id=$1`, [rec.id]))[0].s;
    expect(rec.commission_sen + total).toBe(0);
  });

  it('commission records cannot be edited or deleted (immutable ledger)', async () => {
    const { orderId } = await completedOrder(1000);
    await expect(sql(`update app.commission_records set commission_sen = 0 where order_id=$1`, [orderId])).rejects.toThrow(/append-only|immutable/);
    await expect(tx({ userId: sellerId }, (db) => db.query(`delete from app.commission_records where order_id=$1`, [orderId]))).rejects.toThrow();
  });

  it('a later policy change does not alter earlier transactions', async () => {
    const before = await completedOrder(1000);
    const a = await actor(adminId);
    await tx({ userId: adminId }, (db) => createPolicy(db, a, { label: 'TEST ONLY 10%', rateBps: 1000, universityId: null, categoryId: null, effectiveFrom: new Date(), isSynthetic: true }));
    const after = await completedOrder(1000);
    expect((await sql(`select commission_sen from app.commission_records where order_id=$1`, [before.orderId]))[0].commission_sen).toBe(50);
    expect((await sql(`select commission_sen from app.commission_records where order_id=$1`, [after.orderId]))[0].commission_sen).toBe(100);
    await syntheticPolicy(500);
  });
});

describe('disputes', () => {
  it('opening a dispute marks the payment disputed; resolution restores it and can record a refund', async () => {
    const { paymentId, orderId, buyer } = await completedOrder(3000);
    const b = await actor(buyer);
    const d = await tx({ userId: buyer }, (db) => openDispute(db, b, { orderId }, 'Items arrived damaged and leaking.'));
    expect((await sql(`select status from app.payments where id=$1`, [paymentId]))[0].status).toBe('disputed');
    const s = await actor(sellerId);
    await expect(tx({ userId: sellerId }, (db) => resolveDispute(db, s, d.id, 'resolved_seller', 'nope'))).rejects.toThrow(/permission/);
    const a = await actor(adminId);
    await tx({ userId: adminId }, (db) => resolveDispute(db, a, d.id, 'resolved_buyer', 'Photos confirm damage', 1000));
    expect((await sql(`select status, refunded_sen from app.payments where id=$1`, [paymentId]))[0]).toEqual({ status: 'confirmed', refunded_sen: 1000 });
  });
});

describe('settlement and reconciliation', () => {
  it('seller settles outstanding commission; admin confirms; ledger reconciles', async () => {
    const fresh = await makeUser();
    const b2 = await makeBusiness(fresh, 'aiu', { duitnow: true });
    // move this test onto its own business so balances are predictable
    const saved = biz; biz = b2; const savedSeller = sellerId; sellerId = fresh;
    try {
      await completedOrder(2000); // 100
      await completedOrder(1250); // 63 (62.5 → 63)
      const s = await actor(fresh);
      expect((await tx({ userId: fresh }, (db) => outstandingFor(db, b2.id))).outstanding_sen).toBe(163);
      await expect(tx({ userId: fresh }, (db) => submitSettlement(db, s, b2.id, 200, 'IBG ref 998', null))).rejects.toThrow(/more than your outstanding/);
      const st = await tx({ userId: fresh }, (db) => submitSettlement(db, s, b2.id, 120, 'DuitNow ref 4455', null));
      await expect(tx({ userId: fresh }, (db) => reviewSettlement(db, s, st.id, 'confirmed', null))).rejects.toThrow(/permission/);
      const a = await actor(adminId);
      await tx({ userId: adminId }, (db) => reviewSettlement(db, a, st.id, 'confirmed', null));
      expect((await tx({ userId: fresh }, (db) => outstandingFor(db, b2.id))).outstanding_sen).toBe(43);
      const rows = await tx({ userId: adminId }, (db) => reconcile(db, a));
      const mine = rows.find((r) => r.id === b2.id)!;
      expect(mine.issues).toEqual([]);
      expect(mine).toMatchObject({ commission: 163, allocated: 120, settled: 120, outstanding: 43 });
      expect(rows.every((r) => r.issues.length === 0)).toBe(true);
    } finally { biz = saved; sellerId = savedSeller; }
  });

  it('reconciliation flags a tampered ledger', async () => {
    const a = await actor(adminId);
    const victim = (await sql(`select id, business_id from app.commission_records limit 1`))[0];
    // simulate corruption by bypassing triggers as the owner
    await sql(`alter table app.commission_records disable trigger commission_records_immutable`);
    await sql(`update app.commission_records set commission_sen = commission_sen + 7, seller_net_sen = seller_net_sen - 7 where id=$1`, [victim.id]);
    await sql(`alter table app.commission_records enable trigger commission_records_immutable`);
    const rows = await tx({ userId: adminId }, (db) => reconcile(db, a));
    expect(rows.find((r) => r.id === victim.business_id)!.issues.join(' ')).toMatch(/does not match its rate/);
    await sql(`alter table app.commission_records disable trigger commission_records_immutable`);
    await sql(`update app.commission_records set commission_sen = commission_sen - 7, seller_net_sen = seller_net_sen + 7 where id=$1`, [victim.id]);
    await sql(`alter table app.commission_records enable trigger commission_records_immutable`);
  });
});
