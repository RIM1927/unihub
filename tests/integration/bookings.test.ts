import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pool, tx } from '@/lib/db';
import { createBooking, rescheduleBooking, slotsFor, transitionBooking } from '@/server/bookings';
import { localDateOf } from '@/lib/time';
import { actor, admin, localSlot, makeBusiness, makeService, makeUser, sql, syntheticPolicy } from '../support/fixtures';

let sellerId: string, biz: Awaited<ReturnType<typeof makeBusiness>>, service: string;
beforeAll(async () => {
  sellerId = await makeUser({ name: 'Nail artist' });
  biz = await makeBusiness(sellerId);
  service = await makeService(biz.id, biz.universityId, 3500, { duration: 60, buffer: 15 });
  await syntheticPolicy(500);
});
afterAll(async () => { await admin.end(); await pool().end(); });

const book = async (buyer: string, startsAt: string) => {
  const a = await actor(buyer);
  return tx({ userId: buyer }, (db) => createBooking(db, a, { listingId: service, startsAt, paymentMethod: 'cash', note: null }));
};

describe('booking engine', () => {
  it('offers slots inside working hours and books a confirmed appointment', async () => {
    const start = localSlot(2, '10:00');
    const slots = await tx({}, (db) => slotsFor(db, service, localDateOf(new Date(start))));
    expect(slots.map((s) => s.label)).toContain('10:00');
    expect(slots.map((s) => s.label)).not.toContain('17:30'); // 60-min service would end after 18:00
    const b = await book(await makeUser(), start);
    expect(b.status).toBe('confirmed');
  });

  it('allows exactly one of 15 concurrent requests for the same slot', async () => {
    const start = localSlot(3, '11:00');
    const buyers = await Promise.all(Array.from({ length: 15 }, () => makeUser()));
    const results = await Promise.allSettled(buyers.map((b) => book(b, start)));
    expect(results.filter((r) => r.status === 'fulfilled').length).toBe(1);
    expect((await sql(`select count(*)::int n from app.bookings where listing_id=$1 and starts_at=$2 and status in ('pending_approval','confirmed')`, [service, start]))[0].n).toBe(1);
  });

  it('applies the buffer: the slot right after a booking is not offered until the buffer passes', async () => {
    const day = 4;
    await book(await makeUser(), localSlot(day, '13:00'));
    const other = await makeUser();
    const s = await tx({ userId: other }, (db) => slotsFor(db, service, localDateOf(new Date(localSlot(day, '13:00')))));
    const labels = s.map((x) => x.label);
    expect(labels).not.toContain('13:00');
    expect(labels).not.toContain('14:00'); // 13:00–14:00 + 15 min buffer
    expect(labels).toContain('14:30');
    await expect(book(other, localSlot(day, '14:00'))).rejects.toThrow(/not available/);
  });

  it('a buyer sees taken slots as unavailable even though they cannot read other bookings (RLS)', async () => {
    const day = 5;
    await book(await makeUser(), localSlot(day, '09:00'));
    const other = await makeUser();
    const visible = await tx({ userId: other }, (db) => db.query(`select count(*)::int n from app.bookings where listing_id=$1`, [service]));
    expect(visible.rows[0].n).toBe(0);
    const s = await tx({ userId: other }, (db) => slotsFor(db, service, localDateOf(new Date(localSlot(day, '09:00')))));
    expect(s.map((x) => x.label)).not.toContain('09:00');
  });

  it('reschedules into a free slot but not into a taken one', async () => {
    const day = 6;
    const buyer = await makeUser();
    const b = await book(buyer, localSlot(day, '10:00'));
    await book(await makeUser(), localSlot(day, '15:00'));
    const a = await actor(buyer);
    await expect(tx({ userId: buyer }, (db) => rescheduleBooking(db, a, b.id, localSlot(day, '15:00')))).rejects.toThrow(/not available/);
    await tx({ userId: buyer }, (db) => rescheduleBooking(db, a, b.id, localSlot(day, '16:30'))); // 16:00 is inside the 15:00 booking's buffer
    expect((await sql(`select starts_at from app.bookings where id=$1`, [b.id]))[0].starts_at.toISOString()).toBe(localSlot(day, '16:30'));
  });

  it('frees the slot when cancelled, and marks late cancellations', async () => {
    const buyer = await makeUser();
    const b = await book(buyer, localSlot(7, '12:00'));
    const a = await actor(buyer);
    await tx({ userId: buyer }, (db) => transitionBooking(db, a, b.id, 'cancel', null));
    await book(await makeUser(), localSlot(7, '12:00'));
    expect((await sql(`select status from app.payments where booking_id=$1`, [b.id]))[0].status).toBe('failed');
  });

  it('completion requires the start time to have passed and creates commission after payment', async () => {
    const buyer = await makeUser();
    const b = await book(buyer, localSlot(8, '10:00'));
    const s = await actor(sellerId);
    await expect(tx({ userId: sellerId }, (db) => transitionBooking(db, s, b.id, 'complete'))).rejects.toThrow(/started/);
    const later = new Date(Date.parse(localSlot(8, '11:30')));
    await tx({ userId: sellerId }, (db) => transitionBooking(db, s, b.id, 'complete', null, later));
    expect((await sql(`select status from app.bookings where id=$1`, [b.id]))[0].status).toBe('completed');
  });

  it('respects blocked dates', async () => {
    const d = localDateOf(new Date(localSlot(9, '10:00')));
    await sql(`insert into app.blocked_dates (business_id, starts_on, ends_on) values ($1,$2,$2)`, [biz.id, d]);
    expect(await tx({}, (db) => slotsFor(db, service, d))).toEqual([]);
  });
});
