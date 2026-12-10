'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { tx } from '@/lib/db';
import { CAMPUS_COOKIE } from '@/lib/campus';
import { endSession, getSession, startSession } from '@/lib/session';
import { authenticate, registerUser, requestPasswordReset, resetPassword, sendEmailVerification, verifyEmail, changePassword, revokeOtherSessions } from '@/server/auth';
import { rateLimit } from '@/server/rate-limit';
import { universityBySlug } from '@/server/universities';
import { toActionError, type ActionResult } from '@/lib/errors';
import { headers } from 'next/headers';
import { hmac } from '@/lib/crypto';
import { z } from 'zod';
import { authed, str } from '@/lib/action';

const safeNext = (n: string | null) => (n && n.startsWith('/') && !n.startsWith('//') ? n : '/account');
async function ipKey() {
  const h = await headers();
  return hmac(h.get('x-forwarded-for')?.split(',')[0].trim() ?? h.get('x-real-ip') ?? 'local').slice(0, 24);
}

export async function chooseCampus(fd: FormData) {
  const slug = String(fd.get('university') ?? '');
  const u = await universityBySlug(slug);
  if (!u) redirect('/campuses');
  (await cookies()).set(CAMPUS_COOKIE, u.slug, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 365 });
  const s = await getSession();
  if (s) await tx({ userId: s.actor.id }, (db) => db.query(`update app.profiles set browsing_university_id=$2 where id=$1`, [s.actor.id, u.id]));
  const next = String(fd.get('next') ?? '');
  redirect(next.startsWith('/') && !next.startsWith('//') ? next : `/campus/${u.slug}`);
}

const SignUp = z.object({
  displayName: z.string().trim().min(1, 'Enter your name.').max(80),
  email: z.string().trim().email('Enter a valid email address.').max(254),
  password: z.string().min(10, 'Use at least 10 characters.').max(200),
  terms: z.literal('on', { message: 'Please accept the Terms and Privacy Policy.' }),
});

export async function signUp(_: ActionResult<unknown> | null, fd: FormData): Promise<ActionResult> {
  try {
    await rateLimit(`signup:${await ipKey()}`, 10, 3600);
    const parsed = SignUp.safeParse(Object.fromEntries(fd));
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
    const id = await tx({}, (db) => registerUser(db, parsed.data));
    await startSession(id);
  } catch (e) {
    return toActionError(e);
  }
  redirect('/account/verification?welcome=1');
}

export async function signIn(_: ActionResult<unknown> | null, fd: FormData): Promise<ActionResult> {
  const email = String(fd.get('email') ?? '');
  try {
    await rateLimit(`signin:${await ipKey()}`, 20, 900);
    await rateLimit(`signin-email:${email.toLowerCase()}`, 8, 900);
    const id = await tx({}, (db) => authenticate(db, email, String(fd.get('password') ?? '')));
    await startSession(id);
  } catch (e) {
    return toActionError(e);
  }
  redirect(safeNext(str(fd, 'next')));
}

export async function signOut() {
  await endSession();
  redirect('/');
}

/** POST-only so link scanners in mail clients can't consume the token by prefetching the page. */
export async function verifyEmailAction(_: ActionResult<unknown> | null, fd: FormData): Promise<ActionResult> {
  try { await tx({}, (db) => verifyEmail(db, String(fd.get('token') ?? ''))); } catch (e) { return toActionError(e); }
  redirect('/account/verification?email=confirmed');
}

export async function resendVerification(): Promise<ActionResult> {
  return authed(async (db, actor) => {
    if (actor.emailVerified) return;
    await sendEmailVerification(db, actor.id, actor.email);
  }, { message: 'We sent a new confirmation link.', rate: { key: 'resend', limit: 3, window: 3600 } });
}

export async function forgotPassword(_: ActionResult<unknown> | null, fd: FormData): Promise<ActionResult> {
  try {
    await rateLimit(`forgot:${await ipKey()}`, 5, 3600);
    await tx({}, (db) => requestPasswordReset(db, String(fd.get('email') ?? '')));
    return { ok: true, message: 'If an account exists for that address, a reset link is on its way. It expires in 1 hour.' };
  } catch (e) { return toActionError(e); }
}

export async function resetPasswordAction(_: ActionResult<unknown> | null, fd: FormData): Promise<ActionResult> {
  try {
    await rateLimit(`reset:${await ipKey()}`, 10, 3600);
    await tx({}, (db) => resetPassword(db, String(fd.get('token') ?? ''), String(fd.get('password') ?? '')));
  } catch (e) { return toActionError(e); }
  redirect('/sign-in?reset=1');
}

export async function changePasswordAction(_: ActionResult<unknown> | null, fd: FormData): Promise<ActionResult> {
  return authed((db, actor, sessionId) => changePassword(db, actor.id, String(fd.get('current') ?? ''), String(fd.get('next') ?? ''), sessionId),
    { message: 'Password changed. Other devices were signed out.', rate: { key: 'pwchange', limit: 5, window: 3600 } });
}

export async function signOutOthers(_: ActionResult<unknown> | null): Promise<ActionResult> {
  return authed(async (db, actor, sessionId) => { await revokeOtherSessions(db, actor.id, sessionId); }, { message: 'Signed out of all other devices.', revalidate: ['/account/security'] });
}
