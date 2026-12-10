import 'server-only';
import type { Db } from '@/lib/db';
import { isPgError } from '@/lib/db';
import { conflict, invalid, notFound } from '@/lib/errors';
import type { Actor } from './actor';
import { assertCan } from './actor';
import { audit } from './audit';
import { notify } from './notify';

// ── Users ──────────────────────────────────────────────────────────────
export async function setUserSuspended(db: Db, actor: Actor, userId: string, suspend: boolean, reason: string | null) {
  assertCan(actor, 'user.manage', null);
  if (userId === actor.id) throw invalid('You cannot suspend yourself.');
  if (suspend && !reason?.trim()) throw invalid('A reason is required.');
  const r = await db.query(`update app.users set is_suspended=$2, suspended_reason=$3 where id=$1 returning id`, [userId, suspend, suspend ? reason : null]);
  if (!r.rowCount) throw notFound();
  if (suspend) await db.query(`update app.sessions set revoked_at=now() where user_id=$1 and revoked_at is null`, [userId]);
  await audit(db, { actorId: actor.id, action: suspend ? 'user.suspended' : 'user.restored', entityType: 'user', entityId: userId, details: { reason } });
}

export async function revokeUserSessions(db: Db, actor: Actor, userId: string) {
  assertCan(actor, 'user.manage', null);
  const r = await db.query(`update app.sessions set revoked_at=now() where user_id=$1 and revoked_at is null`, [userId]);
  await audit(db, { actorId: actor.id, action: 'user.sessions_revoked_by_admin', entityType: 'user', entityId: userId, details: { count: r.rowCount } });
}

export async function grantRole(db: Db, actor: Actor, userId: string, role: 'platform_admin' | 'campus_moderator', universityId: string | null) {
  assertCan(actor, 'role.manage', null);
  if (role === 'campus_moderator' && !universityId) throw invalid('Choose the university this moderator covers.');
  if (role === 'platform_admin') universityId = null;
  try {
    await db.query(`insert into app.user_roles (user_id, role_code, university_id, granted_by) values ($1,$2,$3,$4)`, [userId, role, universityId, actor.id]);
  } catch (e) {
    if (isPgError(e, '23505')) throw conflict('That role is already granted.');
    if (isPgError(e, '23503')) throw notFound('User or university not found.');
    throw e;
  }
  await audit(db, { actorId: actor.id, action: 'role.granted', entityType: 'user', entityId: userId, universityId, details: { role } });
  await notify(db, userId, 'admin', `You were granted the ${role.replace('_', ' ')} role`);
}

export async function revokeRole(db: Db, actor: Actor, roleId: string) {
  assertCan(actor, 'role.manage', null);
  const r = await db.query(`delete from app.user_roles where id=$1 returning user_id, role_code, university_id`, [roleId]);
  if (!r.rowCount) throw notFound();
  if (r.rows[0].user_id === actor.id && r.rows[0].role_code === 'platform_admin') throw invalid('You cannot remove your own admin role.');
  await audit(db, { actorId: actor.id, action: 'role.revoked', entityType: 'user', entityId: r.rows[0].user_id, universityId: r.rows[0].university_id, details: { role: r.rows[0].role_code } });
}

// ── Universities ───────────────────────────────────────────────────────
export async function updateUniversity(db: Db, actor: Actor, id: string, s: { name: string; shortName: string; state: string | null; publicBrowsing: boolean; isActive: boolean }) {
  assertCan(actor, 'university.manage', id);
  await db.query(`update app.universities set name=$2, short_name=$3, state=$4, public_browsing=$5, is_active=$6, updated_at=now() where id=$1`,
    [id, s.name.trim(), s.shortName.trim(), s.state, s.publicBrowsing, s.isActive]);
  await audit(db, { actorId: actor.id, action: 'university.updated', entityType: 'university', entityId: id, universityId: id, details: s });
}

export async function createUniversity(db: Db, actor: Actor, s: { slug: string; name: string; shortName: string; state: string | null }) {
  assertCan(actor, 'university.manage', null);
  try {
    const r = await db.query(`insert into app.universities (slug, name, short_name, state, is_active) values ($1,$2,$3,$4,false) returning id`, [s.slug, s.name, s.shortName, s.state]);
    await db.query(`insert into app.campuses (university_id, name) values ($1,'Main campus')`, [r.rows[0].id]);
    await audit(db, { actorId: actor.id, action: 'university.created', entityType: 'university', entityId: r.rows[0].id, details: s });
    return r.rows[0].id as string;
  } catch (e) {
    if (isPgError(e, '23505') || isPgError(e, '23514')) throw invalid('Slug must be unique, lowercase letters, numbers and dashes.');
    throw e;
  }
}

export async function addEmailDomain(db: Db, actor: Actor, universityId: string, domain: string) {
  assertCan(actor, 'university.manage', universityId);
  try {
    await db.query(`insert into app.university_email_domains (university_id, domain) values ($1,$2)`, [universityId, domain.trim().toLowerCase()]);
  } catch (e) {
    if (isPgError(e, '23505')) throw conflict('Domain already added.');
    if (isPgError(e, '23514')) throw invalid('Enter a domain like student.example.edu.my');
    throw e;
  }
  await audit(db, { actorId: actor.id, action: 'university.domain_added', entityType: 'university', entityId: universityId, universityId, details: { domain } });
}
export async function removeEmailDomain(db: Db, actor: Actor, universityId: string, domain: string) {
  assertCan(actor, 'university.manage', universityId);
  await db.query(`delete from app.university_email_domains where university_id=$1 and domain=$2`, [universityId, domain]);
  await audit(db, { actorId: actor.id, action: 'university.domain_removed', entityType: 'university', entityId: universityId, universityId, details: { domain } });
}

export async function addCampus(db: Db, actor: Actor, universityId: string, name: string, city: string | null) {
  assertCan(actor, 'university.manage', universityId);
  try {
    await db.query(`insert into app.campuses (university_id, name, city) values ($1,$2,$3)`, [universityId, name.trim(), city]);
  } catch (e) {
    if (isPgError(e, '23505')) throw conflict('A campus with that name exists.');
    throw e;
  }
  await audit(db, { actorId: actor.id, action: 'university.campus_added', entityType: 'university', entityId: universityId, universityId, details: { name } });
}

// ── Categories ─────────────────────────────────────────────────────────
export async function upsertCategory(db: Db, actor: Actor, c: { id?: string; slug: string; name: string; description: string | null; allowedTypes: string[]; sortOrder: number; isActive: boolean }) {
  assertCan(actor, 'category.manage', null);
  if (c.allowedTypes.length === 0) throw invalid('Allow at least one listing type.');
  if (c.id) {
    await db.query(`update app.categories set slug=$2, name=$3, description=$4, allowed_types=$5::app.listing_type[], sort_order=$6, is_active=$7 where id=$1`,
      [c.id, c.slug, c.name, c.description, c.allowedTypes, c.sortOrder, c.isActive]);
  } else {
    await db.query(`insert into app.categories (slug, name, description, allowed_types, sort_order, is_active) values ($1,$2,$3,$4::app.listing_type[],$5,$6)`,
      [c.slug, c.name, c.description, c.allowedTypes, c.sortOrder, c.isActive]);
  }
  await audit(db, { actorId: actor.id, action: 'category.saved', entityType: 'category', entityId: c.id ?? c.slug, details: c });
}

// ── Content: founders, hackathon story, settings ───────────────────────
export async function updateFounder(db: Db, actor: Actor, slot: number, f: { fullName: string | null; position: string | null; biography: string | null; contribution: string | null; linkedinUrl: string | null; altText: string | null; consent: boolean; publish: boolean }) {
  assertCan(actor, 'content.manage', null);
  try {
    await db.query(
      `update app.founder_profiles set full_name=$2, position=$3, biography=$4, contribution=$5, linkedin_url=$6, alt_text=$7, publication_consent=$8, is_published=$9, updated_by=$10, updated_at=now() where slot=$1`,
      [slot, f.fullName, f.position, f.biography, f.contribution, f.linkedinUrl, f.altText, f.consent, f.publish, actor.id]);
  } catch (e) {
    if (isPgError(e, '23514')) throw invalid('To publish, fill in name, position and biography, record consent, and use a https://linkedin.com/ URL.');
    throw e;
  }
  await audit(db, { actorId: actor.id, action: 'content.founder_updated', entityType: 'founder_profile', entityId: String(slot), details: { publish: f.publish, consent: f.consent } });
}

export async function saveHackathonEntry(db: Db, actor: Actor, e: { id?: string; hackathonName: string | null; eventDate: string | null; teamInfo: string | null; motivation: string | null; journey: string | null; achievement: string | null; award: string | null; awardVerified: boolean; verificationSourceUrl: string | null; publish: boolean }) {
  assertCan(actor, 'content.manage', null);
  const vals = [e.hackathonName, e.eventDate || null, e.teamInfo, e.motivation, e.journey, e.achievement, e.award || null, e.awardVerified, e.verificationSourceUrl || null, e.publish];
  try {
    if (e.id) await db.query(`update app.hackathon_entries set hackathon_name=$2, event_date=$3, team_info=$4, motivation=$5, journey=$6, achievement=$7, award=$8, award_verified=$9, verification_source_url=$10, is_published=$11, updated_at=now() where id=$1`, [e.id, ...vals]);
    else await db.query(`insert into app.hackathon_entries (hackathon_name, event_date, team_info, motivation, journey, achievement, award, award_verified, verification_source_url, is_published) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, vals);
  } catch (err) {
    if (isPgError(err, '23514')) throw invalid('An award can only be published once it is marked verified with a source link.');
    throw err;
  }
  await audit(db, { actorId: actor.id, action: 'content.hackathon_saved', entityType: 'hackathon_entry', entityId: e.id ?? 'new' });
}

export async function setSetting(db: Db, actor: Actor, key: string, value: unknown) {
  const editable = ['order_accept_window_hours', 'review_window_days', 'dispute_window_days', 'contact'];
  if (!editable.includes(key)) throw invalid('Unknown setting.');
  assertCan(actor, 'content.manage', null);
  await db.query(`insert into app.app_settings (key, value, updated_by) values ($1,$2,$3) on conflict (key) do update set value=excluded.value, updated_by=excluded.updated_by, updated_at=now()`,
    [key, JSON.stringify(value), actor.id]);
  await audit(db, { actorId: actor.id, action: 'settings.updated', entityType: 'setting', entityId: key, details: { value } });
}
