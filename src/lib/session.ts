import 'server-only';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { tx } from './db';
import { createSession, revokeSession, SESSION_DAYS, sessionUserId } from '@/server/auth';
import { loadActor, type Actor } from '@/server/actor';

export const SESSION_COOKIE = 'uh_session';

export async function startSession(userId: string) {
  const ua = (await headers()).get('user-agent');
  const token = await tx({ userId }, (db) => createSession(db, userId, ua));
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: SESSION_DAYS * 86400,
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await tx({}, (db) => revokeSession(db, token));
  jar.delete(SESSION_COOKIE);
}

/** Current signed-in actor for this request (memoised per request). */
export const getSession = cache(async (): Promise<{ actor: Actor; sessionId: string } | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return tx({}, async (db) => {
    const s = await sessionUserId(db, token);
    if (!s) return null;
    const actor = await loadActor(db, s.userId);
    return actor ? { actor, sessionId: s.sessionId } : null;
  });
});

export async function getActor(): Promise<Actor | null> {
  return (await getSession())?.actor ?? null;
}

export async function requireActor(next?: string): Promise<Actor> {
  const a = await getActor();
  if (!a) redirect(`/sign-in${next ? `?next=${encodeURIComponent(next)}` : ''}`);
  return a;
}
