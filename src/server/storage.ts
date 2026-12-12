import 'server-only';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import type { Db } from '@/lib/db';
import { invalid } from '@/lib/errors';
import type { Actor } from './actor';
import { can, isVerifiedMember } from './actor';

/**
 * Local-disk object storage for development (STORAGE_DIR). Production should swap the two I/O
 * functions (putObject/getObject) for an S3-compatible bucket; nothing else changes.
 * Private objects are never served from a static path: /media/[id] checks access every time.
 */
const root = () => resolve(process.env.STORAGE_DIR ?? './storage');

async function putObject(key: string, data: Buffer) {
  const p = join(root(), key);
  if (!p.startsWith(root())) throw new Error('bad key');
  await mkdir(dirname(p), { recursive: true });
  await writeFile(p, data);
}
export async function getObject(key: string): Promise<Buffer> {
  const p = join(root(), key);
  if (!p.startsWith(root())) throw new Error('bad key');
  return readFile(p);
}

export async function deleteObject(key: string) {
  const p = join(root(), key);
  if (!p.startsWith(root())) throw new Error('bad key');
  await rm(p, { force: true });
}

export type Purpose =
  | 'listing_image' | 'listing_video' | 'business_logo' | 'business_cover' | 'duitnow_qr'
  | 'verification_document' | 'payment_evidence' | 'settlement_evidence' | 'message_attachment' | 'avatar';

const RULES: Record<Purpose, { kinds: ('image' | 'pdf' | 'video')[]; maxBytes: number; visibility: 'public' | 'private' }> = {
  listing_image: { kinds: ['image'], maxBytes: 8 << 20, visibility: 'public' },
  listing_video: { kinds: ['video'], maxBytes: 40 << 20, visibility: 'public' },
  business_logo: { kinds: ['image'], maxBytes: 4 << 20, visibility: 'public' },
  business_cover: { kinds: ['image'], maxBytes: 8 << 20, visibility: 'public' },
  avatar: { kinds: ['image'], maxBytes: 4 << 20, visibility: 'public' },
  duitnow_qr: { kinds: ['image'], maxBytes: 4 << 20, visibility: 'private' },
  verification_document: { kinds: ['image', 'pdf'], maxBytes: 8 << 20, visibility: 'private' },
  payment_evidence: { kinds: ['image', 'pdf'], maxBytes: 8 << 20, visibility: 'private' },
  settlement_evidence: { kinds: ['image', 'pdf'], maxBytes: 8 << 20, visibility: 'private' },
  message_attachment: { kinds: ['image', 'pdf'], maxBytes: 8 << 20, visibility: 'private' },
};

/** Identify a file by its leading bytes; the browser-declared MIME type is not trusted. */
export function sniff(buf: Buffer): { kind: 'image' | 'pdf' | 'video'; mime: string } | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { kind: 'image', mime: 'image/jpeg' };
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { kind: 'image', mime: 'image/png' };
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return { kind: 'image', mime: 'image/webp' };
  if (buf.subarray(0, 5).toString('ascii') === '%PDF-') return { kind: 'pdf', mime: 'application/pdf' };
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') return { kind: 'video', mime: 'video/mp4' };
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return { kind: 'video', mime: 'video/webm' };
  return null;
}

export interface StoredMedia { id: string; mime: string; width: number | null; height: number | null }

/** Validate, normalise and store an upload. Images are re-encoded to WebP (drops EXIF/GPS metadata). */
export async function storeUpload(
  db: Db,
  opts: { ownerId: string; purpose: Purpose; file: File; altText?: string },
): Promise<StoredMedia> {
  const rule = RULES[opts.purpose];
  if (!opts.file || opts.file.size === 0) throw invalid('Choose a file to upload.');
  if (opts.file.size > rule.maxBytes) throw invalid(`File is too large (max ${Math.round(rule.maxBytes / (1 << 20))} MB).`);
  const raw = Buffer.from(await opts.file.arrayBuffer());
  const kind = sniff(raw);
  if (!kind || !rule.kinds.includes(kind.kind)) throw invalid(`Unsupported file type. Allowed: ${rule.kinds.join(', ')}.`);

  let data = raw, mime = kind.mime, ext = kind.mime.split('/')[1], width: number | null = null, height: number | null = null;
  if (kind.kind === 'image') {
    try {
      const out = await sharp(raw, { failOn: 'error', limitInputPixels: 40_000_000 })
        .rotate()
        .resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer({ resolveWithObject: true });
      data = out.data; width = out.info.width; height = out.info.height; mime = 'image/webp'; ext = 'webp';
    } catch {
      throw invalid('That image could not be read.');
    }
  }
  const id = randomUUID();
  const key = `${rule.visibility}/${opts.purpose}/${id}.${ext}`;
  await putObject(key, data);
  await db.query(
    `insert into app.media_assets (id, owner_id, visibility, storage_key, mime_type, bytes, width, height, alt_text, purpose)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [id, opts.ownerId, rule.visibility, key, mime, data.length, width, height, opts.altText ?? null, opts.purpose],
  );
  return { id, mime, width, height };
}

/** Decide whether `actor` may read media `id`. Public media is readable by anyone. */
export async function canReadMedia(db: Db, actor: Actor | null, id: string): Promise<{ key: string; mime: string } | null> {
  const m = await db.query(`select id, owner_id, visibility, storage_key, mime_type, purpose from app.media_assets where id=$1`, [id]);
  if (!m.rowCount) return null;
  const media = m.rows[0];
  const ok = { key: media.storage_key, mime: media.mime_type };
  if (media.visibility === 'public') return ok;
  if (!actor) return null;
  if (media.owner_id === actor.id) return ok;

  switch (media.purpose) {
    case 'verification_document': {
      const r = await db.query(`select university_id from app.verification_requests where document_media_id=$1`, [id]);
      return r.rowCount && can(actor, 'verification.review', r.rows[0].university_id) ? ok : null;
    }
    case 'duitnow_qr': {
      const r = await db.query(`select id, university_id from app.seller_businesses where duitnow_qr_media_id=$1`, [id]);
      if (!r.rowCount) return null;
      const b = r.rows[0];
      return actor.businesses.some((x) => x.id === b.id) || isVerifiedMember(actor, b.university_id) || can(actor, 'payment.review', b.university_id) ? ok : null;
    }
    case 'payment_evidence': {
      const r = await db.query(
        `select p.business_id, p.buyer_id, p.university_id from app.payment_evidence e join app.payments p on p.id=e.payment_id where e.media_id=$1`, [id]);
      if (!r.rowCount) return null;
      const p = r.rows[0];
      return p.buyer_id === actor.id || actor.businesses.some((x) => x.id === p.business_id) || can(actor, 'payment.review', p.university_id) || can(actor, 'dispute.resolve', p.university_id) ? ok : null;
    }
    case 'settlement_evidence': {
      const r = await db.query(`select business_id, university_id from app.settlements where evidence_media_id=$1`, [id]);
      if (!r.rowCount) return null;
      return actor.businesses.some((x) => x.id === r.rows[0].business_id) || can(actor, 'settlement.review', r.rows[0].university_id) ? ok : null;
    }
    case 'message_attachment': {
      const r = await db.query(
        `select 1 from app.messages msg join app.conversation_members cm on cm.conversation_id = msg.conversation_id
          where msg.attachment_media_id=$1 and cm.user_id=$2`, [id, actor.id]);
      return r.rowCount ? ok : null;
    }
    default:
      return null;
  }
}
