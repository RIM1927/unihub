import 'server-only';
import type { Db } from '@/lib/db';
import { hashPassword, newToken, sha256, verifyPassword } from '@/lib/crypto';
import { AppError, invalid } from '@/lib/errors';
import { queueEmail } from './email';
import { audit } from './audit';

export const SESSION_DAYS = 30;
const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

export function validatePassword(pw: string) {
  if (pw.length < 10) throw invalid('Use at least 10 characters for your password.');
  if (pw.length > 200) throw invalid('Password is too long.');
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) throw invalid('Use letters and at least one number in your password.');
}

export async function registerUser(db: Db, input: { email: string; password: string; displayName: string }) {
  validatePassword(input.password);
  const email = input.email.trim().toLowerCase();
  const exists = await db.query(`select 1 from app.users where email=$1`, [email]);
  if (exists.rowCount) throw new AppError('email_taken', 'An account with this email already exists. Try signing in.');
  const hash = await hashPassword(input.password);
  const u = await db.query(`insert into app.users (email, password_hash) values ($1,$2) returning id`, [email, hash]);
  const id = u.rows[0].id as string;
  await db.query(`insert into app.profiles (id, display_name) values ($1,$2)`, [id, input.displayName.trim()]);
  await sendEmailVerification(db, id, email);
  await audit(db, { actorId: id, action: 'user.register', entityType: 'user', entityId: id });
  return id;
}

async function issueEmailToken(db: Db, userId: string, purpose: 'verify_email' | 'reset_password', minutes: number) {
  const token = newToken();
  await db.query(`update app.email_tokens set used_at = now() where user_id=$1 and purpose=$2 and used_at is null`, [userId, purpose]);
  await db.query(
    `insert into app.email_tokens (user_id, purpose, token_hash, expires_at) values ($1,$2,$3, now() + make_interval(mins => $4))`,
    [userId, purpose, sha256(token), minutes]);
  return token;
}

export async function sendEmailVerification(db: Db, userId: string, email: string) {
  const token = await issueEmailToken(db, userId, 'verify_email', 60 * 24);
  await queueEmail(db, email, 'Confirm your UniHub email address',
    `Confirm your email address to finish setting up UniHub:\n\n${site()}/verify-email?token=${token}\n\nThis link expires in 24 hours.`);
}

export async function consumeEmailToken(db: Db, token: string, purpose: 'verify_email' | 'reset_password') {
  const r = await db.query(
    `update app.email_tokens set used_at = now()
      where token_hash=$1 and purpose=$2 and used_at is null and expires_at > now() returning user_id`, [sha256(token), purpose]);
  if (!r.rowCount) throw new AppError('bad_token', 'This link is invalid or has expired. Request a new one.');
  return r.rows[0].user_id as string;
}

export async function verifyEmail(db: Db, token: string) {
  const userId = await consumeEmailToken(db, token, 'verify_email');
  await db.query(`update app.users set email_verified_at = coalesce(email_verified_at, now()) where id=$1`, [userId]);
  await audit(db, { actorId: userId, action: 'user.email_verified', entityType: 'user', entityId: userId });
  return userId;
}

export async function requestPasswordReset(db: Db, emailRaw: string) {
  const email = emailRaw.trim().toLowerCase();
  const u = await db.query(`select id from app.users where email=$1`, [email]);
  if (!u.rowCount) return; // same response either way: no account enumeration
  const token = await issueEmailToken(db, u.rows[0].id, 'reset_password', 60);
  await queueEmail(db, email, 'Reset your UniHub password',
    `Someone asked to reset the password for this account. If it was you, open:\n\n${site()}/reset-password?token=${token}\n\nThe link expires in 1 hour. If it wasn't you, ignore this email.`);
}

export async function resetPassword(db: Db, token: string, newPassword: string) {
  validatePassword(newPassword);
  const userId = await consumeEmailToken(db, token, 'reset_password');
  await db.query(`update app.users set password_hash=$2 where id=$1`, [userId, await hashPassword(newPassword)]);
  // Recovery signs out every device.
  await db.query(`update app.sessions set revoked_at = now() where user_id=$1 and revoked_at is null`, [userId]);
  // Resetting by email link also proves ownership of the address.
  await db.query(`update app.users set email_verified_at = coalesce(email_verified_at, now()) where id=$1`, [userId]);
  await audit(db, { actorId: userId, action: 'user.password_reset', entityType: 'user', entityId: userId });
  return userId;
}

export async function authenticate(db: Db, emailRaw: string, password: string) {
  const email = emailRaw.trim().toLowerCase();
  const u = await db.query(`select id, password_hash, is_suspended, suspended_reason from app.users where email=$1`, [email]);
  // Hash anyway on unknown email to keep timing similar.
  const ok = u.rowCount ? await verifyPassword(password, u.rows[0].password_hash) : (await verifyPassword(password, 'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAA'), false);
  if (!ok) throw new AppError('bad_credentials', 'Email or password is incorrect.', 401);
  if (u.rows[0].is_suspended) throw new AppError('suspended', 'This account is suspended. Contact UniHub support.', 403);
  return u.rows[0].id as string;
}

export async function createSession(db: Db, userId: string, userAgent: string | null) {
  const token = newToken();
  await db.query(
    `insert into app.sessions (user_id, token_hash, user_agent, expires_at) values ($1,$2,$3, now() + make_interval(days => $4))`,
    [userId, sha256(token), userAgent?.slice(0, 300) ?? null, SESSION_DAYS]);
  await db.query(`update app.users set last_login_at = now() where id=$1`, [userId]);
  return token;
}

export async function sessionUserId(db: Db, token: string): Promise<{ userId: string; sessionId: string } | null> {
  const r = await db.query(
    `update app.sessions s set last_seen_at = now()
       from app.users u
      where s.token_hash=$1 and s.revoked_at is null and s.expires_at > now() and u.id = s.user_id and not u.is_suspended
      returning s.user_id, s.id`, [sha256(token)]);
  return r.rowCount ? { userId: r.rows[0].user_id, sessionId: r.rows[0].id } : null;
}

export async function revokeSession(db: Db, token: string) {
  await db.query(`update app.sessions set revoked_at = now() where token_hash=$1 and revoked_at is null`, [sha256(token)]);
}

export async function revokeOtherSessions(db: Db, userId: string, keepSessionId: string) {
  const r = await db.query(`update app.sessions set revoked_at = now() where user_id=$1 and id <> $2 and revoked_at is null`, [userId, keepSessionId]);
  await audit(db, { actorId: userId, action: 'user.sessions_revoked', entityType: 'user', entityId: userId, details: { count: r.rowCount } });
  return r.rowCount ?? 0;
}

export async function changePassword(db: Db, userId: string, current: string, next: string, keepSessionId: string) {
  const u = await db.query(`select password_hash from app.users where id=$1`, [userId]);
  if (!(await verifyPassword(current, u.rows[0].password_hash))) throw invalid('Your current password is incorrect.');
  validatePassword(next);
  await db.query(`update app.users set password_hash=$2 where id=$1`, [userId, await hashPassword(next)]);
  await revokeOtherSessions(db, userId, keepSessionId);
}
