import 'server-only';
import { cookies } from 'next/headers';
import { universityById, universityBySlug, type University } from '@/server/universities';
import { getActor } from './session';
import { assertCanTransact } from '@/server/actor';
import type { AppError } from './errors';

export const CAMPUS_COOKIE = 'uh_uni';

/** The university the visitor is browsing: cookie → profile preference → first verified membership → none. */
export async function browsingUniversity(): Promise<University | null> {
  const slug = (await cookies()).get(CAMPUS_COOKIE)?.value;
  if (slug) {
    const u = await universityBySlug(slug);
    if (u?.is_active) return u;
  }
  const actor = await getActor();
  if (actor?.browsingUniversityId) return universityById(actor.browsingUniversityId);
  const m = actor?.memberships.find((x) => x.status === 'approved');
  return m ? universityById(m.universityId) : null;
}

/** Why the current visitor cannot transact at a university: 'sign_in' | 'email_unverified' | 'not_member' | 'suspended' | null. */
export async function transactBlocker(universityId: string): Promise<string | null> {
  const a = await getActor();
  if (!a) return 'sign_in';
  try { assertCanTransact(a, universityId); return null; } catch (e) { return (e as AppError).code ?? 'blocked'; }
}
