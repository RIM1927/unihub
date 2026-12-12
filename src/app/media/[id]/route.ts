import { read } from '@/lib/db';
import { getActor } from '@/lib/session';
import { canReadMedia, getObject } from '@/server/storage';
import { UUID_RE } from '@/lib/action';

/** Serves stored media. Private items are re-authorised on every request and never cached publicly. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) return new Response('Not found', { status: 404 });
  const actor = await getActor();
  const access = await read({ userId: actor?.id ?? null }, (db) => canReadMedia(db, actor, id));
  if (!access) return new Response('Not found', { status: 404 });
  let body: Buffer;
  try { body = await getObject(access.key); } catch { return new Response('File missing', { status: 404 }); }
  const isPrivate = access.key.startsWith('private/');
  return new Response(new Uint8Array(body), {
    headers: {
      'Content-Type': access.mime,
      'Content-Length': String(body.length),
      'Cache-Control': isPrivate ? 'private, no-store' : 'public, max-age=86400, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': access.mime === 'application/pdf' ? 'attachment' : 'inline',
      ...(isPrivate ? { 'Content-Security-Policy': "default-src 'none'; sandbox" } : {}),
    },
  });
}
