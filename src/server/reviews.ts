import 'server-only';
import type { Db } from '@/lib/db';
import { isPgError } from '@/lib/db';
import { conflict, forbidden, invalid, notFound } from '@/lib/errors';
import type { Actor } from './actor';
import { assertCan, businessRole } from './actor';
import { audit } from './audit';
import { notifyBusiness } from './notify';

/** Only the buyer of a completed transaction may review it, once, within the review window. */
export async function createReview(db: Db, actor: Actor, source: { orderId?: string; bookingId?: string }, rating: number, body: string | null) {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw invalid('Choose a rating from 1 to 5.');
  const t = source.orderId
    ? await db.query(`select o.id, o.buyer_id, o.business_id, o.university_id, o.status, o.completed_at, (select listing_id from app.order_items where order_id=o.id order by line_total_sen desc limit 1) as listing_id from app.orders o where o.id=$1`, [source.orderId])
    : await db.query(`select b.id, b.buyer_id, b.business_id, b.university_id, b.status, b.completed_at, b.listing_id from app.bookings b where b.id=$1`, [source.bookingId]);
  if (!t.rowCount) throw notFound();
  const x = t.rows[0];
  if (x.buyer_id !== actor.id) throw forbidden('Only the buyer can review this.');
  if (x.status !== 'completed') throw conflict('You can review once the transaction is completed.');
  const days = Number((await db.query(`select value from app.app_settings where key='review_window_days'`)).rows[0]?.value ?? 7);
  if (x.completed_at && Date.now() - new Date(x.completed_at).getTime() > days * 86400_000) throw conflict(`Reviews close ${days} days after completion.`);
  try {
    await db.query('savepoint rv');
    const r = await db.query(
      `insert into app.reviews (university_id, business_id, listing_id, author_id, order_id, booking_id, rating, body) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
      [x.university_id, x.business_id, x.listing_id, actor.id, source.orderId ?? null, source.bookingId ?? null, rating, body?.trim() || null]);
    await db.query('release savepoint rv');
    await audit(db, { actorId: actor.id, action: 'review.created', entityType: 'review', entityId: r.rows[0].id, universityId: x.university_id });
    await notifyBusiness(db, x.business_id, 'review', `New ${rating}-star review`, body?.slice(0, 140) ?? undefined, '/studio/reviews');
    return r.rows[0].id as string;
  } catch (e) {
    if (isPgError(e, '23505')) { await db.query('rollback to savepoint rv'); throw conflict('You have already reviewed this.'); }
    throw e;
  }
}

export async function replyToReview(db: Db, actor: Actor, reviewId: string, reply: string) {
  const r = await db.query(`select business_id, seller_reply from app.reviews where id=$1`, [reviewId]);
  if (!r.rowCount) throw notFound();
  if (!businessRole(actor, r.rows[0].business_id)) throw forbidden();
  if (r.rows[0].seller_reply) throw conflict('You have already replied.');
  if (!reply.trim() || reply.length > 1000) throw invalid('Write a reply up to 1000 characters.');
  await db.query(`update app.reviews set seller_reply=$2, seller_replied_at=now() where id=$1`, [reviewId, reply.trim()]);
}

export async function moderateReview(db: Db, actor: Actor, reviewId: string, hide: boolean, reason: string | null) {
  const r = await db.query(`select university_id from app.reviews where id=$1`, [reviewId]);
  if (!r.rowCount) throw notFound();
  assertCan(actor, 'review.moderate', r.rows[0].university_id);
  if (hide && !reason?.trim()) throw invalid('A reason is required.');
  await db.query(`update app.reviews set is_hidden=$2, hidden_reason=$3 where id=$1`, [reviewId, hide, hide ? reason : null]);
  await audit(db, { actorId: actor.id, action: hide ? 'review.hidden' : 'review.restored', entityType: 'review', entityId: reviewId, universityId: r.rows[0].university_id, details: { reason } });
}
