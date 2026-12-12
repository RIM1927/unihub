import 'server-only';
import { revalidatePath } from 'next/cache';
import { tx } from './db';
import { getSession } from './session';
import { AppError, toActionError, type ActionResult } from './errors';
import type { Actor } from '@/server/actor';
import type { Db } from './db';
import { rateLimit } from '@/server/rate-limit';

/** Read a form string field (trimmed); empty → null. */
export const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : null;
};
export const reqStr = (fd: FormData, k: string, label = k) => {
  const v = str(fd, k);
  if (!v) throw new AppError('invalid', `${label} is required.`);
  return v;
};
export const int = (fd: FormData, k: string) => {
  const v = str(fd, k);
  if (v === null) return null;
  const n = Number(v);
  if (!Number.isInteger(n)) throw new AppError('invalid', `${k} must be a whole number.`);
  return n;
};
export const bool = (fd: FormData, k: string) => fd.get(k) === 'on' || fd.get(k) === 'true';
export const file = (fd: FormData, k: string) => {
  const f = fd.get(k);
  return f instanceof File && f.size > 0 ? f : null;
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const uuid = (fd: FormData, k: string) => {
  const v = str(fd, k);
  if (!v || !UUID.test(v)) throw new AppError('invalid', 'Invalid reference.');
  return v;
};

/**
 * Wrap a server action: require a signed-in actor, run inside one RLS-scoped transaction,
 * map errors to safe messages, and revalidate paths afterwards.
 */
export async function authed<T>(
  fn: (db: Db, actor: Actor, sessionId: string) => Promise<T>,
  opts: { revalidate?: string[]; message?: string; rate?: { key: string; limit: number; window: number } } = {},
): Promise<ActionResult<T>> {
  try {
    const s = await getSession();
    if (!s) return { ok: false, error: 'Please sign in to continue.' };
    if (opts.rate) await rateLimit(`${opts.rate.key}:${s.actor.id}`, opts.rate.limit, opts.rate.window);
    const data = await tx({ userId: s.actor.id }, (db) => fn(db, s.actor, s.sessionId));
    for (const p of opts.revalidate ?? []) revalidatePath(p, 'layout');
    return { ok: true, data, message: opts.message };
  } catch (e) {
    return toActionError(e);
  }
}

export const UUID_RE = UUID;
