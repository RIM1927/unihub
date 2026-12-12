import 'server-only';
import type { Db } from '@/lib/db';
import { conflict, invalid, notFound } from '@/lib/errors';
import type { Actor } from './actor';
import { assertCan } from './actor';
import { audit } from './audit';

export const REPORT_REASONS = {
  prohibited_item: 'Prohibited item or service',
  scam_or_fraud: 'Scam or fraud',
  harassment: 'Harassment',
  misleading: 'Misleading or inaccurate',
  offensive: 'Offensive content',
  safety: 'Safety concern',
  other: 'Something else',
} as const;
type Target = 'listing' | 'business' | 'review' | 'message' | 'user';

async function universityOfTarget(db: Db, type: Target, id: string): Promise<string | null> {
  const sql: Record<Target, string> = {
    listing: `select university_id from app.listings where id=$1`,
    business: `select university_id from app.seller_businesses where id=$1`,
    review: `select university_id from app.reviews where id=$1`,
    message: `select c.university_id from app.messages m join app.conversations c on c.id=m.conversation_id where m.id=$1`,
    user: `select null::uuid as university_id from app.users where id=$1`,
  };
  const r = await db.query(sql[type], [id]);
  if (!r.rowCount) throw notFound('That item no longer exists.');
  return r.rows[0].university_id;
}

export async function createReport(db: Db, actor: Actor, type: Target, targetId: string, reason: keyof typeof REPORT_REASONS, note: string | null) {
  if (!(reason in REPORT_REASONS)) throw invalid('Choose a reason.');
  const uni = await universityOfTarget(db, type, targetId);
  const dup = await db.query(`select 1 from app.reports where reporter_id=$1 and target_type=$2 and target_id=$3 and status='open'`, [actor.id, type, targetId]);
  if (dup.rowCount) throw conflict('You have already reported this. Our moderators will review it.');
  const r = await db.query(`insert into app.reports (university_id, reporter_id, target_type, target_id, reason, note) values ($1,$2,$3,$4,$5,$6) returning id`,
    [uni, actor.id, type, targetId, reason, note?.trim() || null]);
  await audit(db, { actorId: actor.id, action: 'report.created', entityType: type, entityId: targetId, universityId: uni });
  return r.rows[0].id as string;
}

export async function handleReport(db: Db, actor: Actor, reportId: string, status: 'actioned' | 'dismissed', note: string) {
  const r = await db.query(`select university_id, status from app.reports where id=$1 for update`, [reportId]);
  if (!r.rowCount) throw notFound();
  assertCan(actor, 'report.handle', r.rows[0].university_id);
  if (r.rows[0].status !== 'open') throw conflict('Already handled.');
  if (!note.trim()) throw invalid('Add a resolution note.');
  await db.query(`update app.reports set status=$2, handled_by=$3, handled_at=now(), resolution_note=$4 where id=$1`, [reportId, status, actor.id, note.trim()]);
  await audit(db, { actorId: actor.id, action: `report.${status}`, entityType: 'report', entityId: reportId, universityId: r.rows[0].university_id, details: { note } });
}
