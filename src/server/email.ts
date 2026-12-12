import 'server-only';
import type { Db } from '@/lib/db';

/**
 * Emails are written to app.email_outbox in the same transaction as the event.
 * Delivery happens in deliverOutbox(). With no provider configured, nothing is sent and the
 * outbox row keeps provider = null — the development mail viewer (/dev/mail) reads it.
 * We never report an email as delivered unless a provider accepted it.
 */
export async function queueEmail(db: Db, to: string, subject: string, body: string) {
  await db.query(`insert into app.email_outbox (to_email, subject, body_text) values ($1,$2,$3)`, [to, subject, body]);
}

export function emailProviderConfigured(): boolean {
  return process.env.EMAIL_PROVIDER === 'resend' && !!process.env.EMAIL_API_KEY && !!process.env.EMAIL_FROM_ADDRESS;
}

/** Sends pending outbox rows through Resend's HTTP API when configured. Implemented, not externally verified. */
export async function deliverOutbox(db: Db, limit = 20): Promise<{ sent: number; failed: number; skipped: boolean }> {
  if (!emailProviderConfigured()) return { sent: 0, failed: 0, skipped: true };
  const rows = await db.query(
    `select id, to_email, subject, body_text from app.email_outbox where sent_at is null and error is null
      order by id limit $1 for update skip locked`, [limit]);
  let sent = 0, failed = 0;
  for (const r of rows.rows) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.EMAIL_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: process.env.EMAIL_FROM_ADDRESS, to: r.to_email, subject: r.subject, text: r.body_text }),
      });
      if (!res.ok) throw new Error(`provider responded ${res.status}`);
      await db.query(`update app.email_outbox set sent_at = now(), provider = 'resend' where id = $1`, [r.id]);
      sent++;
    } catch (e) {
      await db.query(`update app.email_outbox set error = $2, provider = 'resend' where id = $1`, [r.id, String(e).slice(0, 500)]);
      failed++;
    }
  }
  return { sent, failed, skipped: false };
}
