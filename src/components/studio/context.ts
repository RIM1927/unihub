import 'server-only';
import { cookies } from 'next/headers';
import { requireActor } from '@/lib/session';
import { read } from '@/lib/db';
import { businessRow, pickBusiness } from '@/server/studio-queries';
import { BIZ_COOKIE } from './constants';

/** Resolve the actor and the business they're working on (?b= → cookie → first). Null business = none yet. */
export async function studio(path: string, wanted?: string | null) {
  const actor = await requireActor(path);
  const cookieBiz = (await cookies()).get(BIZ_COOKIE)?.value ?? null;
  const pick = pickBusiness(actor, wanted ?? cookieBiz);
  if (!pick) return { actor, biz: null as null };
  const biz = await read({ userId: actor.id }, (db) => businessRow(db, actor, pick.id));
  return { actor, biz };
}

export type StudioBiz = NonNullable<Awaited<ReturnType<typeof studio>>['biz']>;
