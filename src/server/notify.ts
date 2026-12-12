import 'server-only';
import type { Db } from '@/lib/db';
import { queueEmail } from './email';

export const NOTIFICATION_TYPES = {
  order_new: 'New orders',
  order_update: 'Order status updates',
  booking_new: 'New booking requests',
  booking_update: 'Booking confirmations and changes',
  request_update: 'Request quotes and decisions',
  payment_update: 'Payment confirmations',
  message: 'New messages',
  verification: 'Verification decisions',
  business: 'Business approval decisions',
  dispute: 'Dispute updates',
  admin: 'Administrative actions',
  review: 'New reviews',
} as const;
export type NotificationType = keyof typeof NOTIFICATION_TYPES;

/** Create an in-app notification (respecting preferences) and queue an email copy if the user wants one. */
export async function notify(
  db: Db,
  userId: string,
  type: NotificationType,
  title: string,
  body?: string,
  linkPath?: string,
) {
  const pref = await db.query(`select in_app, email from app.notification_preferences where user_id=$1 and type=$2`, [userId, type]);
  const inApp = pref.rowCount ? pref.rows[0].in_app : true;
  const email = pref.rowCount ? pref.rows[0].email : type !== 'message';
  if (inApp) {
    await db.query(`insert into app.notifications (user_id, type, title, body, link_path) values ($1,$2,$3,$4,$5)`,
      [userId, type, title, body ?? null, linkPath ?? null]);
  }
  if (email) {
    const u = await db.query(`select email from app.users where id=$1`, [userId]);
    if (u.rowCount) {
      const site = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
      await queueEmail(db, u.rows[0].email, title, `${body ?? title}\n\n${linkPath ? site + linkPath : site}`);
    }
  }
}

export async function notifyBusiness(db: Db, businessId: string, type: NotificationType, title: string, body?: string, linkPath?: string) {
  const members = await db.query(`select user_id from app.business_members where business_id=$1`, [businessId]);
  for (const m of members.rows) await notify(db, m.user_id, type, title, body, linkPath);
}
