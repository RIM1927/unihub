import { NextResponse, type NextRequest } from 'next/server';
import { getSession } from '@/lib/session';
import { tx } from '@/lib/db';
import { openConversation } from '@/server/messaging';
import { toActionError } from '@/lib/errors';
import { UUID_RE } from '@/lib/action';

/**
 * Opens (or finds) the conversation linked to an order, booking or request, e.g. from Business Studio:
 * /messages/new?order=<id>. Membership is checked by openConversation. GET is idempotent (find-or-create
 * of a thread both parties are already entitled to), so no state changes beyond that.
 */
export async function GET(req: NextRequest) {
  const s = await getSession();
  if (!s) return NextResponse.redirect(new URL('/sign-in?next=/messages', req.url), 303);
  const sp = req.nextUrl.searchParams;
  const order = sp.get('order'), booking = sp.get('booking'), request = sp.get('request');
  const id = order ?? booking ?? request;
  if (!id || !UUID_RE.test(id)) return NextResponse.redirect(new URL('/messages', req.url), 303);
  try {
    const conv = await tx({ userId: s.actor.id }, async (db) => {
      const table = order ? 'orders' : booking ? 'bookings' : 'service_requests';
      const r = await db.query(`select business_id from app.${table} where id=$1`, [id]);
      if (!r.rowCount) throw new Error('not found');
      return openConversation(db, s.actor, { businessId: r.rows[0].business_id, orderId: order, bookingId: booking, requestId: request });
    });
    return NextResponse.redirect(new URL(`/messages/${conv}`, req.url), 303);
  } catch (e) {
    const msg = e instanceof Error && e.message === 'not found' ? 'Conversation not found.' : toActionError(e).error;
    return NextResponse.redirect(new URL(`/messages?error=${encodeURIComponent(msg)}`, req.url), 303);
  }
}
