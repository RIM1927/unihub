import 'server-only';
import type { Db } from '@/lib/db';
import { isPgError } from '@/lib/db';
import { conflict, forbidden, invalid, notFound } from '@/lib/errors';
import type { Actor } from './actor';
import { assertBusinessMember, assertCan } from './actor';
import { audit } from './audit';
import { slugify } from './businesses';

export type ListingType = 'product' | 'service_appointment' | 'service_request';

export interface ListingInput {
  title: string; description: string; categoryId: string; basePriceSen: number | null; priceNote: string | null;
}

async function businessOf(db: Db, businessId: string) {
  const r = await db.query(`select id, university_id, status from app.seller_businesses where id=$1`, [businessId]);
  if (!r.rowCount) throw notFound('Business not found.');
  return r.rows[0] as { id: string; university_id: string; status: string };
}

async function checkCategory(db: Db, categoryId: string, type: ListingType) {
  const c = await db.query(`select allowed_types from app.categories where id=$1 and is_active`, [categoryId]);
  if (!c.rowCount) throw invalid('Choose a category.');
  const allowed: string[] = typeof c.rows[0].allowed_types === 'string'
    ? c.rows[0].allowed_types.replace(/[{}]/g, '').split(',') : c.rows[0].allowed_types;
  if (!allowed.includes(type)) throw invalid('That listing type is not offered in this category.');
}

export async function createListing(
  db: Db, actor: Actor, businessId: string, type: ListingType, input: ListingInput,
  extra: { variants?: { name: string; priceSen: number; stock: number }[]; service?: { durationMinutes: number; bufferMinutes: number; requiresApproval: boolean; locationLabel: string | null; isOnline: boolean } },
) {
  assertBusinessMember(actor, businessId);
  const b = await businessOf(db, businessId);
  if (b.status === 'suspended') throw forbidden('This business is suspended.');
  await checkCategory(db, input.categoryId, type);
  if (type === 'product' && (!extra.variants || extra.variants.length === 0)) throw invalid('Add at least one option with a price and stock.');
  if (type === 'service_appointment' && !extra.service) throw invalid('Add a duration for this service.');
  if (type === 'service_appointment' && input.basePriceSen === null) throw invalid('Set a price.');

  let slug = slugify(input.title);
  if ((await db.query(`select 1 from app.listings where business_id=$1 and slug=$2`, [businessId, slug])).rowCount) slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
  const basePrice = type === 'product' ? Math.min(...extra.variants!.map((v) => v.priceSen)) : input.basePriceSen;
  try {
    const r = await db.query(
      `insert into app.listings (business_id, university_id, category_id, type, status, slug, title, description, base_price_sen, price_note)
       values ($1,$2,$3,$4,'draft',$5,$6,$7,$8,$9) returning id`,
      [businessId, b.university_id, input.categoryId, type, slug, input.title.trim(), input.description.trim(), basePrice, input.priceNote]);
    const id = r.rows[0].id as string;
    if (type === 'product') {
      let i = 0;
      for (const v of extra.variants!) {
        const vr = await db.query(`insert into app.product_variants (listing_id, name, price_sen, sort_order) values ($1,$2,$3,$4) returning id`, [id, v.name.trim(), v.priceSen, i++]);
        await db.query(`insert into app.inventory (variant_id, on_hand) values ($1,$2)`, [vr.rows[0].id, v.stock]);
        if (v.stock > 0) await db.query(`insert into app.stock_adjustments (variant_id, delta, reason, actor_id) values ($1,$2,'restock',$3)`, [vr.rows[0].id, v.stock, actor.id]);
      }
    }
    if (type === 'service_appointment') {
      const s = extra.service!;
      await db.query(`insert into app.services (listing_id, duration_minutes, buffer_minutes, requires_approval, location_label, is_online) values ($1,$2,$3,$4,$5,$6)`,
        [id, s.durationMinutes, s.bufferMinutes, s.requiresApproval, s.locationLabel, s.isOnline]);
    }
    await audit(db, { actorId: actor.id, action: 'listing.create', entityType: 'listing', entityId: id, universityId: b.university_id });
    return { id, slug };
  } catch (e) {
    if (isPgError(e, '23514') || isPgError(e, '23505')) throw invalid('Check the details: titles 3–120 characters, prices and stock must be valid, option names unique.');
    throw e;
  }
}

export async function updateListing(db: Db, actor: Actor, listingId: string, input: ListingInput, service?: { durationMinutes: number; bufferMinutes: number; requiresApproval: boolean; locationLabel: string | null; isOnline: boolean }) {
  const l = await listingForEdit(db, actor, listingId);
  await checkCategory(db, input.categoryId, l.type);
  await db.query(
    `update app.listings set title=$2, description=$3, category_id=$4, price_note=$5,
       base_price_sen = case when type='product' then base_price_sen else $6 end, updated_at=now() where id=$1`,
    [listingId, input.title.trim(), input.description.trim(), input.categoryId, input.priceNote, input.basePriceSen]);
  if (l.type === 'service_appointment' && service) {
    await db.query(`update app.services set duration_minutes=$2, buffer_minutes=$3, requires_approval=$4, location_label=$5, is_online=$6 where listing_id=$1`,
      [listingId, service.durationMinutes, service.bufferMinutes, service.requiresApproval, service.locationLabel, service.isOnline]);
  }
  await audit(db, { actorId: actor.id, action: 'listing.update', entityType: 'listing', entityId: listingId });
}

export async function listingForEdit(db: Db, actor: Actor, listingId: string) {
  const r = await db.query(`select id, business_id, university_id, type, status from app.listings where id=$1`, [listingId]);
  if (!r.rowCount) throw notFound('Listing not found.');
  assertBusinessMember(actor, r.rows[0].business_id);
  return r.rows[0] as { id: string; business_id: string; university_id: string; type: ListingType; status: string };
}

export async function setListingStatus(db: Db, actor: Actor, listingId: string, status: 'active' | 'paused' | 'draft') {
  const l = await listingForEdit(db, actor, listingId);
  if (l.status === 'removed') throw forbidden('This listing was removed by a moderator.');
  if (status === 'active') {
    const b = await businessOf(db, l.business_id);
    if (b.status !== 'approved') throw conflict('Your business must be approved before listings go live.');
    if (l.type === 'product') {
      const v = await db.query(`select count(*)::int n from app.product_variants where listing_id=$1 and is_active`, [listingId]);
      if (v.rows[0].n === 0) throw invalid('Add at least one active option first.');
    }
  }
  await db.query(`update app.listings set status=$2, updated_at=now() where id=$1`, [listingId, status]);
  await audit(db, { actorId: actor.id, action: `listing.${status}`, entityType: 'listing', entityId: listingId, universityId: l.university_id });
}

export async function addVariant(db: Db, actor: Actor, listingId: string, name: string, priceSen: number, stock: number) {
  const l = await listingForEdit(db, actor, listingId);
  if (l.type !== 'product') throw invalid('Only products have options.');
  try {
    const vr = await db.query(`insert into app.product_variants (listing_id, name, price_sen, sort_order) values ($1,$2,$3,(select coalesce(max(sort_order),0)+1 from app.product_variants where listing_id=$1)) returning id`, [listingId, name.trim(), priceSen]);
    await db.query(`insert into app.inventory (variant_id, on_hand) values ($1,$2)`, [vr.rows[0].id, stock]);
    if (stock > 0) await db.query(`insert into app.stock_adjustments (variant_id, delta, reason, actor_id) values ($1,$2,'restock',$3)`, [vr.rows[0].id, stock, actor.id]);
  } catch (e) {
    if (isPgError(e, '23505')) throw invalid('An option with that name already exists.');
    if (isPgError(e, '23514')) throw invalid('Check price and stock.');
    throw e;
  }
  await refreshBasePrice(db, listingId);
}

export async function updateVariant(db: Db, actor: Actor, variantId: string, priceSen: number, isActive: boolean) {
  const v = await db.query(`select listing_id from app.product_variants where id=$1`, [variantId]);
  if (!v.rowCount) throw notFound();
  await listingForEdit(db, actor, v.rows[0].listing_id);
  await db.query(`update app.product_variants set price_sen=$2, is_active=$3 where id=$1`, [variantId, priceSen, isActive]);
  await refreshBasePrice(db, v.rows[0].listing_id);
}

async function refreshBasePrice(db: Db, listingId: string) {
  await db.query(`update app.listings set base_price_sen = coalesce((select min(price_sen) from app.product_variants where listing_id=$1 and is_active), base_price_sen), updated_at=now() where id=$1`, [listingId]);
}

/** Manual stock adjustment. Uses a conditional update so stock can never go below zero. */
export async function adjustStock(db: Db, actor: Actor, variantId: string, delta: number, reason: 'restock' | 'correction') {
  if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 10000) throw invalid('Enter a whole number change.');
  const v = await db.query(`select listing_id from app.product_variants where id=$1`, [variantId]);
  if (!v.rowCount) throw notFound();
  await listingForEdit(db, actor, v.rows[0].listing_id);
  const r = await db.query(`update app.inventory set on_hand = on_hand + $2, updated_at=now() where variant_id=$1 and on_hand + $2 >= 0 returning on_hand`, [variantId, delta]);
  if (!r.rowCount) throw invalid('Stock cannot go below zero.');
  await db.query(`insert into app.stock_adjustments (variant_id, delta, reason, actor_id) values ($1,$2,$3,$4)`, [variantId, delta, reason, actor.id]);
  return r.rows[0].on_hand as number;
}

export async function attachListingMedia(db: Db, actor: Actor, listingId: string, mediaId: string) {
  await listingForEdit(db, actor, listingId);
  const n = await db.query(`select count(*)::int n from app.listing_media where listing_id=$1`, [listingId]);
  if (n.rows[0].n >= 8) throw invalid('Up to 8 photos or videos per listing.');
  await db.query(`insert into app.listing_media (listing_id, media_id, position) values ($1,$2,$3)`, [listingId, mediaId, n.rows[0].n]);
}

export async function removeListingMedia(db: Db, actor: Actor, listingId: string, mediaId: string) {
  await listingForEdit(db, actor, listingId);
  await db.query(`delete from app.listing_media where listing_id=$1 and media_id=$2`, [listingId, mediaId]);
}

/** Moderator removal / restore. */
export async function moderateListing(db: Db, actor: Actor, listingId: string, action: 'remove' | 'restore', reason: string | null) {
  const r = await db.query(`select id, university_id, status from app.listings where id=$1 for update`, [listingId]);
  if (!r.rowCount) throw notFound();
  assertCan(actor, 'listing.moderate', r.rows[0].university_id);
  if (action === 'remove' && !reason?.trim()) throw invalid('A reason is required.');
  await db.query(`update app.listings set status=$2, removed_reason=$3, updated_at=now() where id=$1`,
    [listingId, action === 'remove' ? 'removed' : 'paused', action === 'remove' ? reason : null]);
  await audit(db, { actorId: actor.id, action: `listing.${action}`, entityType: 'listing', entityId: listingId, universityId: r.rows[0].university_id, details: { reason } });
}
