import 'server-only';
import type { Db } from '@/lib/db';

export async function audit(
  db: Db,
  e: { actorId: string | null; action: string; entityType: string; entityId?: string | null; universityId?: string | null; details?: unknown },
) {
  await db.query(
    `insert into app.audit_logs (actor_id, action, entity_type, entity_id, university_id, details)
     values ($1,$2,$3,$4,$5,$6)`,
    [e.actorId, e.action, e.entityType, e.entityId ?? null, e.universityId ?? null, e.details ? JSON.stringify(e.details) : null],
  );
}
