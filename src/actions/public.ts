'use server';
import { headers } from 'next/headers';
import { z } from 'zod';
import { q } from '@/lib/db';
import { hmac } from '@/lib/crypto';
import { getActor } from '@/lib/session';
import { rateLimit } from '@/server/rate-limit';
import { toActionError, type ActionResult } from '@/lib/errors';

const Contact = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email('Enter a valid email.').max(254),
  topic: z.enum(['account', 'order', 'booking', 'payment', 'seller', 'safety', 'press', 'other']),
  body: z.string().trim().min(10, 'Write at least 10 characters.').max(4000),
});

export async function contactAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  try {
    if (fd.get('website')) return { ok: true, message: 'Thanks — we’ll be in touch.' }; // honeypot: silently drop bots
    const h = await headers();
    await rateLimit(`contact:${hmac(h.get('x-forwarded-for') ?? 'local').slice(0, 24)}`, 5, 3600);
    const p = Contact.safeParse(Object.fromEntries(fd));
    if (!p.success) return { ok: false, error: p.error.issues[0].message };
    const actor = await getActor();
    await q(`insert into app.support_requests (user_id, email, name, topic, body) values ($1,$2,$3,$4,$5)`, [actor?.id ?? null, p.data.email, p.data.name, p.data.topic, p.data.body]);
    return { ok: true, message: 'Thanks — your message reached the UniHub team.' };
  } catch (e) { return toActionError(e); }
}
