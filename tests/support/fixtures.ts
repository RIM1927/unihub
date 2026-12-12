// Test fixtures. Setup writes go through the owner connection (bypasses RLS) so each test controls state;
// the code under test always runs through tx() as the RLS-restricted application role.
import pg from 'pg';
import { randomUUID } from 'node:crypto';
import { tx } from '@/lib/db';
import { loadActor, type Actor } from '@/server/actor';

export const admin = new pg.Pool({ connectionString: process.env.DATABASE_ADMIN_URL_TEST, max: 4 });

export async function sql<T = any>(text: string, params: unknown[] = []): Promise<T[]> {
  return (await admin.query(text, params)).rows as T[];
}

export async function uni(slug: string): Promise<string> {
  return (await sql(`select id from app.universities where slug=$1`, [slug]))[0].id;
}

export async function makeUser(opts: { verifiedAt?: string | null; name?: string } = {}) {
  const id = randomUUID();
  const email = `${id.slice(0, 8)}@test.local`;
  await sql(`insert into app.users (id, email, password_hash, email_verified_at) values ($1,$2,'x',now())`, [id, email]);
  await sql(`insert into app.profiles (id, display_name) values ($1,$2)`, [id, opts.name ?? 'Test User']);
  if (opts.verifiedAt !== null) {
    const u = await uni(opts.verifiedAt ?? 'aiu');
    await sql(`insert into app.university_memberships (user_id, university_id, status, method, approved_at) values ($1,$2,'approved','document',now())`, [id, u]);
  }
  return id;
}

export async function actor(userId: string): Promise<Actor> {
  return (await tx({ userId }, (db) => loadActor(db, userId)))!;
}

export async function grant(userId: string, role: 'platform_admin' | 'campus_moderator', uniSlug: string | null) {
  await sql(`insert into app.user_roles (user_id, role_code, university_id) values ($1,$2,$3)`, [userId, role, uniSlug ? await uni(uniSlug) : null]);
}

export async function makeBusiness(ownerId: string, uniSlug = 'aiu', opts: { duitnow?: boolean; delivery?: boolean } = {}) {
  const u = await uni(uniSlug);
  const id = randomUUID();
  await sql(`insert into app.seller_businesses (id, university_id, owner_id, slug, name, description, status, accepts_cash, accepts_duitnow, offers_pickup, offers_delivery, delivery_fee_sen, approved_at)
             values ($1,$2,$3,$4,'Test Biz','A test business for automated tests.','approved',true,$5,true,$6,$7,now())`,
    [id, u, ownerId, `biz-${id.slice(0, 8)}`, !!opts.duitnow, !!opts.delivery, opts.delivery ? 300 : 0]);
  await sql(`insert into app.business_members (business_id, user_id, role) values ($1,$2,'owner')`, [id, ownerId]);
  await sql(`insert into app.booking_settings (business_id, min_notice_minutes, max_days_ahead, slot_step_minutes) values ($1,0,60,30)`, [id]);
  const pp = (await sql(`insert into app.business_pickup_points (business_id, label) values ($1,'Library entrance') returning id`, [id]))[0].id;
  if (opts.duitnow) {
    const m = randomUUID();
    await sql(`insert into app.media_assets (id, owner_id, visibility, storage_key, mime_type, bytes, purpose) values ($1,$2,'private',$3,'image/webp',10,'duitnow_qr')`, [m, ownerId, `private/duitnow_qr/${m}.webp`]);
    await sql(`update app.seller_businesses set duitnow_qr_media_id=$2 where id=$1`, [id, m]);
  }
  return { id, universityId: u, pickupPointId: pp as string };
}

export async function category(slug: string) {
  return (await sql(`select id from app.categories where slug=$1`, [slug]))[0].id as string;
}

export async function makeProduct(businessId: string, universityId: string, priceSen: number, stock: number) {
  const l = randomUUID();
  await sql(`insert into app.listings (id, business_id, university_id, category_id, type, status, slug, title, description, base_price_sen)
             values ($1,$2,$3,$4,'product','active',$5,'Brownie box','Fudgy brownies',$6)`, [l, businessId, universityId, await category('food-snacks'), `p-${l.slice(0, 8)}`, priceSen]);
  const v = (await sql(`insert into app.product_variants (listing_id, name, price_sen) values ($1,'Box of 6',$2) returning id`, [l, priceSen]))[0].id;
  await sql(`insert into app.inventory (variant_id, on_hand) values ($1,$2)`, [v, stock]);
  return { listingId: l, variantId: v as string };
}

export async function makeService(businessId: string, universityId: string, priceSen: number, opts: { duration?: number; buffer?: number; approval?: boolean } = {}) {
  const l = randomUUID();
  await sql(`insert into app.listings (id, business_id, university_id, category_id, type, status, slug, title, description, base_price_sen)
             values ($1,$2,$3,$4,'service_appointment','active',$5,'Gel manicure','Classic gel set',$6)`, [l, businessId, universityId, await category('beauty-nails'), `s-${l.slice(0, 8)}`, priceSen]);
  await sql(`insert into app.services (listing_id, duration_minutes, buffer_minutes, requires_approval) values ($1,$2,$3,$4)`, [l, opts.duration ?? 60, opts.buffer ?? 0, !!opts.approval]);
  for (let wd = 0; wd < 7; wd++) await sql(`insert into app.working_hours (business_id, weekday, start_time, end_time) values ($1,$2,'09:00','18:00')`, [businessId, wd]);
  return l;
}

export async function syntheticPolicy(rateBps = 500, universitySlug: string | null = null) {
  const u = universitySlug ? await uni(universitySlug) : null;
  await sql(`update app.commission_policies set effective_to = now() where effective_to is null and is_synthetic and university_id is not distinct from $1`, [u]);
  return (await sql(`insert into app.commission_policies (label, rate_bps, university_id, effective_from, is_synthetic) values ('TEST ONLY',$1,$2, now() - interval '1 minute', true) returning id`, [rateBps, u]))[0].id as string;
}

export const key = () => randomUUID().replace(/-/g, '');

/** A UTC instant for local Malaysia date+time, n days from today. */
export function localSlot(daysAhead: number, hhmm: string): string {
  const now = new Date(Date.now() + 8 * 3600_000);
  now.setUTCDate(now.getUTCDate() + daysAhead);
  const d = now.toISOString().slice(0, 10);
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(Date.parse(`${d}T00:00:00Z`) + (h * 60 + m - 480) * 60_000).toISOString();
}
