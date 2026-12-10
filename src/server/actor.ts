import 'server-only';
import type { Db } from '@/lib/db';
import { forbidden, AppError } from '@/lib/errors';

export interface Actor {
  id: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  suspended: boolean;
  browsingUniversityId: string | null;
  roles: { role: string; universityId: string | null }[];
  /** permission → set of university ids, or '*' for platform-wide */
  grants: Record<string, string[]>;
  memberships: { universityId: string; status: string; universityName: string; shortName: string }[];
  businesses: { id: string; universityId: string; role: string; status: string; name: string; slug: string }[];
}

export async function loadActor(db: Db, userId: string): Promise<Actor | null> {
  const u = await db.query(
    `select u.id, u.email, u.email_verified_at, u.is_suspended, p.display_name, p.browsing_university_id
       from app.users u join app.profiles p on p.id = u.id where u.id = $1`, [userId]);
  if (!u.rowCount) return null;
  const row = u.rows[0];
  const roles = await db.query(
    `select ur.role_code, ur.university_id, rp.permission_code
       from app.user_roles ur join app.role_permissions rp on rp.role_code = ur.role_code
      where ur.user_id = $1`, [userId]);
  const grants: Record<string, string[]> = {};
  const roleSet = new Map<string, { role: string; universityId: string | null }>();
  for (const r of roles.rows) {
    roleSet.set(`${r.role_code}:${r.university_id ?? '*'}`, { role: r.role_code, universityId: r.university_id });
    (grants[r.permission_code] ??= []).push(r.university_id ?? '*');
  }
  const mem = await db.query(
    `select m.university_id, m.status, un.name, un.short_name
       from app.university_memberships m join app.universities un on un.id = m.university_id
      where m.user_id = $1 order by m.created_at`, [userId]);
  const biz = await db.query(
    `select b.id, b.university_id, bm.role, b.status, b.name, b.slug
       from app.business_members bm join app.seller_businesses b on b.id = bm.business_id
      where bm.user_id = $1 order by b.created_at`, [userId]);
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    emailVerified: !!row.email_verified_at,
    suspended: row.is_suspended,
    browsingUniversityId: row.browsing_university_id,
    roles: [...roleSet.values()],
    grants,
    memberships: mem.rows.map((m) => ({ universityId: m.university_id, status: m.status, universityName: m.name, shortName: m.short_name })),
    businesses: biz.rows.map((b) => ({ id: b.id, universityId: b.university_id, role: b.role, status: b.status, name: b.name, slug: b.slug })),
  };
}

// ── Pure permission helpers (unit-tested) ──────────────────────────────
export const isAdmin = (a: Actor) => a.roles.some((r) => r.role === 'platform_admin');
export const isModeratorAnywhere = (a: Actor) => a.roles.some((r) => r.role === 'campus_moderator');
export const moderatedUniversities = (a: Actor) =>
  a.roles.filter((r) => r.role === 'campus_moderator' && r.universityId).map((r) => r.universityId as string);

/** Does the actor hold `permission` for `universityId` (or platform-wide when universityId is null)? */
export function can(a: Actor, permission: string, universityId: string | null): boolean {
  const scopes = a.grants[permission];
  if (!scopes) return false;
  if (scopes.includes('*')) return true;
  return universityId !== null && scopes.includes(universityId);
}

export function assertCan(a: Actor, permission: string, universityId: string | null) {
  if (!can(a, permission, universityId)) throw forbidden();
}

/** Universities the actor can act on for a permission: 'all' or a list. */
export function scopeFor(a: Actor, permission: string): 'all' | string[] {
  const scopes = a.grants[permission] ?? [];
  return scopes.includes('*') ? 'all' : scopes;
}

export const isVerifiedMember = (a: Actor, universityId: string) =>
  a.memberships.some((m) => m.universityId === universityId && m.status === 'approved');

/** Required for any campus-restricted transaction (order, booking, message, review, request). */
export function assertCanTransact(a: Actor, universityId: string) {
  if (a.suspended) throw new AppError('suspended', 'Your account is suspended.', 403);
  if (!a.emailVerified) throw new AppError('email_unverified', 'Verify your email address first.', 403);
  if (!isVerifiedMember(a, universityId))
    throw new AppError('not_member', 'You need a verified student affiliation with this university to do that.', 403);
}

export const businessRole = (a: Actor, businessId: string) => a.businesses.find((b) => b.id === businessId)?.role ?? null;

export function assertBusinessMember(a: Actor, businessId: string) {
  if (!businessRole(a, businessId)) throw forbidden('You are not a member of this business.');
}
