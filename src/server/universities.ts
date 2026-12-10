import 'server-only';
import type { Db } from '@/lib/db';
import { q } from '@/lib/db';
import { AppError, invalid, notFound } from '@/lib/errors';
import { hmac, sixDigitCode } from '@/lib/crypto';
import type { Actor } from './actor';
import { assertCan } from './actor';
import { audit } from './audit';
import { queueEmail } from './email';
import { notify } from './notify';
import { deleteObject } from './storage';

export interface University { id: string; slug: string; name: string; short_name: string; state: string | null; public_browsing: boolean; is_active: boolean; is_example: boolean }

export async function listUniversities(activeOnly = true): Promise<University[]> {
  const r = await q<University>(`select id, slug, name, short_name, state, public_browsing, is_active, is_example
                                   from app.universities ${activeOnly ? 'where is_active' : ''} order by name`);
  return r.rows;
}

export async function universityBySlug(slug: string): Promise<University | null> {
  const r = await q<University>(`select id, slug, name, short_name, state, public_browsing, is_active, is_example from app.universities where slug=$1`, [slug]);
  return r.rows[0] ?? null;
}

export async function universityById(id: string): Promise<University | null> {
  const r = await q<University>(`select id, slug, name, short_name, state, public_browsing, is_active, is_example from app.universities where id=$1`, [id]);
  return r.rows[0] ?? null;
}

export async function campusesOf(universityId: string) {
  return (await q(`select id, name, city from app.campuses where university_id=$1 and is_active order by name`, [universityId])).rows;
}

// ── Affiliation verification ───────────────────────────────────────────

async function ensureMembership(db: Db, userId: string, universityId: string, campusId: string | null) {
  const r = await db.query(
    `insert into app.university_memberships (user_id, university_id, campus_id, status)
     values ($1,$2,$3,'pending')
     on conflict (user_id, university_id) do update set campus_id = coalesce(excluded.campus_id, app.university_memberships.campus_id), updated_at = now()
     returning id, status`, [userId, universityId, campusId]);
  return r.rows[0] as { id: string; status: string };
}

function domainOf(email: string) { return email.trim().toLowerCase().split('@')[1] ?? ''; }

/** Step 1 of the institutional-email path: send a code to an address on a configured domain. */
export async function startInstitutionalVerification(db: Db, actor: Actor, universityId: string, campusId: string | null, institutionalEmail: string) {
  const email = institutionalEmail.trim().toLowerCase();
  const dom = domainOf(email);
  const d = await db.query(`select 1 from app.university_email_domains where university_id=$1 and (domain=$2 or $2 like '%.' || domain)`, [universityId, dom]);
  if (!d.rowCount) throw invalid('That email domain is not configured for this university. Use document verification instead.');
  const m = await ensureMembership(db, actor.id, universityId, campusId);
  if (m.status === 'approved') throw invalid('You are already verified for this university.');
  const code = sixDigitCode();
  await db.query(`update app.verification_requests set status='expired' where membership_id=$1 and status='pending' and method='institutional_email'`, [m.id]);
  const vr = await db.query(
    `insert into app.verification_requests (membership_id, user_id, university_id, method, institutional_email, code_hash, code_expires_at)
     values ($1,$2,$3,'institutional_email',$4,$5, now() + interval '15 minutes') returning id`,
    [m.id, actor.id, universityId, email, hmac(code)]);
  await db.query(`update app.university_memberships set status='pending', method='institutional_email', institutional_email=$2 where id=$1`, [m.id, email]);
  await queueEmail(db, email, 'Your UniHub student verification code',
    `Your verification code is ${code}. It expires in 15 minutes. If you didn't request this, ignore this email.`);
  return vr.rows[0].id as string;
}

/** Step 2: confirm the code. Max 5 attempts. */
export async function confirmInstitutionalCode(db: Db, actor: Actor, requestId: string, code: string) {
  const r = await db.query(
    `select id, membership_id, university_id, code_hash, code_expires_at, attempts, status from app.verification_requests
      where id=$1 and user_id=$2 and method='institutional_email' for update`, [requestId, actor.id]);
  if (!r.rowCount) throw notFound('Verification request not found.');
  const vr = r.rows[0];
  if (vr.status !== 'pending') throw invalid('This code is no longer valid. Request a new one.');
  if (new Date(vr.code_expires_at) < new Date()) {
    await db.query(`update app.verification_requests set status='expired' where id=$1`, [vr.id]);
    throw invalid('This code has expired. Request a new one.');
  }
  if (vr.attempts >= 5) throw new AppError('too_many', 'Too many incorrect attempts. Request a new code.');
  if (hmac(code.trim()) !== vr.code_hash) {
    await db.query(`update app.verification_requests set attempts = attempts + 1 where id=$1`, [vr.id]);
    throw invalid('That code is incorrect.');
  }
  await db.query(`update app.verification_requests set status='approved', reviewed_at=now(), code_hash=null where id=$1`, [vr.id]);
  await db.query(`update app.university_memberships set status='approved', approved_at=now(), updated_at=now() where id=$1`, [vr.membership_id]);
  await audit(db, { actorId: actor.id, action: 'verification.approved_by_email', entityType: 'verification_request', entityId: vr.id, universityId: vr.university_id });
}

/** Document path: membership pending + request referencing a private document. Resubmission allowed after rejection. */
export async function submitDocumentVerification(db: Db, actor: Actor, universityId: string, campusId: string | null, documentMediaId: string) {
  const m = await ensureMembership(db, actor.id, universityId, campusId);
  if (m.status === 'approved') throw invalid('You are already verified for this university.');
  const open = await db.query(`select 1 from app.verification_requests where membership_id=$1 and status='pending' and method='document'`, [m.id]);
  if (open.rowCount) throw invalid('You already have a request waiting for review.');
  const vr = await db.query(
    `insert into app.verification_requests (membership_id, user_id, university_id, method, document_media_id) values ($1,$2,$3,'document',$4) returning id`,
    [m.id, actor.id, universityId, documentMediaId]);
  await db.query(`update app.university_memberships set status='pending', method='document', updated_at=now() where id=$1`, [m.id]);
  await audit(db, { actorId: actor.id, action: 'verification.submitted', entityType: 'verification_request', entityId: vr.rows[0].id, universityId });
  return vr.rows[0].id as string;
}

export async function reviewVerification(db: Db, actor: Actor, requestId: string, decision: 'approved' | 'rejected', reason: string | null) {
  const r = await db.query(`select id, membership_id, user_id, university_id, status, method from app.verification_requests where id=$1 for update`, [requestId]);
  if (!r.rowCount) throw notFound('Request not found.');
  const vr = r.rows[0];
  assertCan(actor, 'verification.review', vr.university_id);
  if (vr.status !== 'pending') throw invalid('This request has already been decided.');
  if (vr.user_id === actor.id) throw invalid('You cannot review your own request.');
  if (decision === 'rejected' && !reason?.trim()) throw invalid('Give a reason so the student knows what to fix.');
  await db.query(`update app.verification_requests set status=$2, decision_reason=$3, reviewed_by=$4, reviewed_at=now() where id=$1`,
    [vr.id, decision, reason, actor.id]);
  await db.query(`update app.university_memberships set status=$2::app.membership_status, approved_at = case when $2::text='approved' then now() else approved_at end, updated_at=now() where id=$1`,
    [vr.membership_id, decision]);
  await audit(db, { actorId: actor.id, action: `verification.${decision}`, entityType: 'verification_request', entityId: vr.id, universityId: vr.university_id, details: { reason } });
  await notify(db, vr.user_id, 'verification',
    decision === 'approved' ? 'Your student affiliation is verified' : 'Your verification needs another look',
    decision === 'approved' ? 'You can now order, book and sell on your campus.' : `Reason: ${reason}. You can resubmit from your account.`,
    '/account/verification');
}

/**
 * Retention control: 30 days after a decision, delete the document file and its media record.
 * The decision itself (status, reviewer, reason, dates) is kept.
 */
export async function purgeDecidedDocuments(db: Db, olderThanDays = 30) {
  const due = await db.query(
    `select v.id, v.document_media_id, m.storage_key from app.verification_requests v join app.media_assets m on m.id = v.document_media_id
      where v.status <> 'pending' and v.reviewed_at < now() - make_interval(days => $1) for update of v`, [olderThanDays]);
  for (const row of due.rows) {
    await db.query(`update app.verification_requests set document_media_id = null, document_deleted_at = now() where id = $1`, [row.id]);
    await db.query(`delete from app.media_assets where id = $1`, [row.document_media_id]);
    await deleteObject(row.storage_key);
  }
  return due.rowCount ?? 0;
}
