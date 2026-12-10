import { tx } from '@/lib/db';
import { expireStaleOrders } from '@/server/orders';
import { expireStaleBookingRequests } from '@/server/bookings';
import { purgeDecidedDocuments } from '@/server/universities';
import { deliverOutbox } from '@/server/email';
import { timingSafeEqual } from 'node:crypto';

/**
 * Scheduled jobs (call every 10–15 minutes from Vercel Cron or any scheduler):
 * expire unaccepted orders and unapproved past bookings, deliver queued email, apply document retention,
 * prune old rate-limit rows. Requires Authorization: Bearer <CRON_SECRET>.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = (req.headers.get('authorization') ?? '').replace(/^Bearer /, '');
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) return new Response('Unauthorized', { status: 401 });
  const result = await tx({ system: true }, async (db) => ({
    ordersExpired: await expireStaleOrders(db),
    bookingsExpired: await expireStaleBookingRequests(db),
    documentsPurged: await purgeDecidedDocuments(db, 30),
    email: await deliverOutbox(db),
    rateLimitRowsPruned: (await db.query(`delete from app.rate_limits where window_start < now() - interval '1 day'`)).rowCount,
  }));
  return Response.json({ ok: true, ...result });
}
