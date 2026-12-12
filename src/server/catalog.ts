import 'server-only';
import { q } from '@/lib/db';

export interface ListingFilters {
  universityId: string;
  q?: string;
  category?: string;      // slug
  type?: 'product' | 'service_appointment' | 'service_request';
  minPriceSen?: number;
  maxPriceSen?: number;
  minRating?: number;
  availability?: 'in_stock' | 'bookable' | 'requests';
  sort?: 'relevance' | 'newest' | 'price_asc' | 'price_desc' | 'rating';
  page?: number;
  pageSize?: number;
  businessId?: string;
}

export interface ListingCard {
  id: string; slug: string; title: string; type: string; base_price_sen: number | null; price_note: string | null;
  rating_avg: string | null; rating_count: number; business_name: string; business_slug: string; verified_business: boolean;
  category_name: string; category_slug: string; university_slug: string; image_id: string | null; in_stock: boolean | null; is_synthetic: boolean;
  duration_minutes: number | null;
}

/** Build the marketplace query. Exported for unit testing of the generated SQL/params. */
export function buildListingQuery(f: ListingFilters) {
  const params: unknown[] = [f.universityId];
  const where = [`l.university_id = $1`, `l.status = 'active'`, `b.status = 'approved'`];
  const p = (v: unknown) => { params.push(v); return `$${params.length}`; };
  let rank = '0';
  if (f.q && f.q.trim()) {
    const term = f.q.trim().slice(0, 100);
    const ts = p(term);
    const like = p(`%${term.replace(/[%_\\]/g, (m) => `\\${m}`)}%`);
    where.push(`(l.search @@ websearch_to_tsquery('simple', ${ts}) or l.title ilike ${like} or b.name ilike ${like})`);
    rank = `ts_rank(l.search, websearch_to_tsquery('simple', ${ts}))`;
  }
  if (f.category) where.push(`c.slug = ${p(f.category)}`);
  if (f.type) where.push(`l.type = ${p(f.type)}::app.listing_type`);
  if (f.businessId) where.push(`l.business_id = ${p(f.businessId)}`);
  if (Number.isSafeInteger(f.minPriceSen)) where.push(`l.base_price_sen >= ${p(f.minPriceSen)}`);
  if (Number.isSafeInteger(f.maxPriceSen)) where.push(`l.base_price_sen <= ${p(f.maxPriceSen)}`);
  if (f.minRating && f.minRating >= 1 && f.minRating <= 5) where.push(`coalesce(l.rating_avg, 0) >= ${p(f.minRating)}`);
  if (f.availability === 'in_stock') where.push(`l.type = 'product' and exists (select 1 from app.product_variants v join app.inventory i on i.variant_id = v.id where v.listing_id = l.id and v.is_active and i.on_hand > 0)`);
  if (f.availability === 'bookable') where.push(`l.type = 'service_appointment' and exists (select 1 from app.working_hours wh where wh.business_id = l.business_id)`);
  if (f.availability === 'requests') where.push(`l.type = 'service_request'`);
  const order = {
    relevance: f.q ? `${rank} desc, l.created_at desc` : `l.rating_count desc, l.created_at desc`,
    newest: 'l.created_at desc',
    price_asc: 'l.base_price_sen asc nulls last, l.created_at desc',
    price_desc: 'l.base_price_sen desc nulls last, l.created_at desc',
    rating: 'l.rating_avg desc nulls last, l.rating_count desc',
  }[f.sort ?? 'relevance'];
  const size = Math.min(Math.max(f.pageSize ?? 24, 1), 60);
  const page = Math.max(f.page ?? 1, 1);
  const base = `from app.listings l join app.seller_businesses b on b.id = l.business_id join app.categories c on c.id = l.category_id
                join app.universities u on u.id = l.university_id where ${where.join(' and ')}`;
  const sql = `select l.id, l.slug, l.title, l.type, l.base_price_sen, l.price_note, l.rating_avg, l.rating_count, l.is_synthetic,
                      b.name as business_name, b.slug as business_slug, b.verified_business, c.name as category_name, c.slug as category_slug, u.slug as university_slug,
                      (select lm.media_id from app.listing_media lm join app.media_assets ma on ma.id = lm.media_id and ma.mime_type like 'image/%'
                        where lm.listing_id = l.id order by lm.position limit 1) as image_id,
                      case when l.type = 'product' then exists (select 1 from app.product_variants v join app.inventory i on i.variant_id = v.id where v.listing_id = l.id and v.is_active and i.on_hand > 0) end as in_stock,
                      (select duration_minutes from app.services s where s.listing_id = l.id) as duration_minutes
               ${base} order by ${order} limit ${size + 1} offset ${(page - 1) * size}`;
  return { sql, params, size, page, countSql: `select count(*)::int n ${base}` };
}

export async function searchListings(f: ListingFilters) {
  const { sql, params, size, page, countSql } = buildListingQuery(f);
  const [rows, count] = await Promise.all([q<ListingCard>(sql, params), q<{ n: number }>(countSql, params)]);
  return { items: rows.rows.slice(0, size), hasMore: rows.rows.length > size, page, total: count.rows[0].n };
}

export async function categoriesWithCounts(universityId: string) {
  return (await q(
    `select c.id, c.slug, c.name, c.description, c.allowed_types,
            (select count(*)::int from app.listings l join app.seller_businesses b on b.id = l.business_id
              where l.category_id = c.id and l.university_id = $1 and l.status='active' and b.status='approved') as n
       from app.categories c where c.is_active order by c.sort_order`, [universityId])).rows;
}

export async function allCategories() {
  return (await q(`select id, slug, name, allowed_types from app.categories where is_active order by sort_order`)).rows;
}

export async function listingDetail(universitySlug: string, businessSlug: string, listingSlug: string) {
  const r = await q(
    `select l.*, b.id as business_id, b.name as business_name, b.slug as business_slug, b.verified_business, b.status as business_status,
            b.offers_pickup, b.offers_delivery, b.delivery_fee_sen, b.delivery_note, b.accepts_cash, b.accepts_duitnow, (b.duitnow_qr_media_id is not null) as has_qr,
            b.logo_media_id, b.booking_cancel_cutoff_minutes, b.is_synthetic as business_synthetic,
            c.name as category_name, c.slug as category_slug, u.slug as university_slug, u.name as university_name, u.short_name,
            s.duration_minutes, s.buffer_minutes, s.requires_approval, s.location_label, s.is_online
       from app.listings l join app.seller_businesses b on b.id = l.business_id join app.universities u on u.id = l.university_id
       join app.categories c on c.id = l.category_id left join app.services s on s.listing_id = l.id
      where u.slug=$1 and b.slug=$2 and l.slug=$3`, [universitySlug, businessSlug, listingSlug]);
  const l = r.rows[0];
  if (!l) return null;
  const [variants, media, reviews, pickup] = await Promise.all([
    q(`select v.id, v.name, v.price_sen, v.is_active, coalesce(i.on_hand,0) as on_hand from app.product_variants v left join app.inventory i on i.variant_id=v.id where v.listing_id=$1 and v.is_active order by v.sort_order`, [l.id]),
    q(`select ma.id, ma.mime_type, ma.alt_text, ma.width, ma.height from app.listing_media lm join app.media_assets ma on ma.id = lm.media_id where lm.listing_id=$1 order by lm.position`, [l.id]),
    q(`select r.id, r.rating, r.body, r.seller_reply, r.created_at, r.is_synthetic, p.display_name from app.reviews r join app.profiles p on p.id = r.author_id
        where r.listing_id=$1 and not r.is_hidden order by r.created_at desc limit 20`, [l.id]),
    q(`select id, label from app.business_pickup_points where business_id=$1 and is_active order by label`, [l.business_id]),
  ]);
  return { listing: l, variants: variants.rows, media: media.rows, reviews: reviews.rows, pickupPoints: pickup.rows };
}

export async function relatedListings(universityId: string, categorySlug: string, excludeId: string) {
  const r = await searchListings({ universityId, category: categorySlug, pageSize: 5, sort: 'rating' });
  return r.items.filter((x) => x.id !== excludeId).slice(0, 4);
}

export async function storefront(universitySlug: string, businessSlug: string) {
  const r = await q(
    `select b.*, u.name as university_name, u.slug as university_slug, u.short_name, c.name as category_name,
            (select round(avg(rating)::numeric,1) from app.reviews rv where rv.business_id=b.id and not rv.is_hidden) as rating_avg,
            (select count(*)::int from app.reviews rv where rv.business_id=b.id and not rv.is_hidden) as rating_count,
            (select count(*)::int from app.orders o where o.business_id=b.id and o.status='completed')
              + (select count(*)::int from app.bookings k where k.business_id=b.id and k.status='completed') as completed_count
       from app.seller_businesses b join app.universities u on u.id=b.university_id left join app.categories c on c.id=b.primary_category_id
      where u.slug=$1 and b.slug=$2`, [universitySlug, businessSlug]);
  const b = r.rows[0];
  if (!b) return null;
  const [hours, pickup, reviews] = await Promise.all([
    q(`select weekday, to_char(start_time,'HH24:MI') s, to_char(end_time,'HH24:MI') e from app.working_hours where business_id=$1 order by weekday, start_time`, [b.id]),
    q(`select label from app.business_pickup_points where business_id=$1 and is_active order by label`, [b.id]),
    q(`select r.rating, r.body, r.seller_reply, r.created_at, r.is_synthetic, p.display_name, l.title as listing_title from app.reviews r join app.profiles p on p.id=r.author_id
        left join app.listings l on l.id=r.listing_id where r.business_id=$1 and not r.is_hidden order by r.created_at desc limit 10`, [b.id]),
  ]);
  return { business: b, hours: hours.rows, pickupPoints: pickup.rows, reviews: reviews.rows };
}

export async function featuredBusinesses(universityId: string, limit = 6) {
  return (await q(
    `select b.id, b.name, b.slug, b.description, b.verified_business, b.cover_media_id, b.logo_media_id, b.is_synthetic, c.name as category_name, u.slug as university_slug,
            (select count(*)::int from app.listings l where l.business_id=b.id and l.status='active') as listing_count,
            (select round(avg(rating)::numeric,1) from app.reviews rv where rv.business_id=b.id and not rv.is_hidden) as rating_avg
       from app.seller_businesses b join app.universities u on u.id=b.university_id left join app.categories c on c.id=b.primary_category_id
      where b.university_id=$1 and b.status='approved'
      order by (select count(*) from app.orders o where o.business_id=b.id and o.status='completed') desc, b.approved_at desc nulls last limit $2`, [universityId, limit])).rows;
}

export async function universityStats(universityId: string) {
  const r = await q(
    `select (select count(*)::int from app.seller_businesses where university_id=$1 and status='approved') as businesses,
            (select count(*)::int from app.listings l join app.seller_businesses b on b.id=l.business_id where l.university_id=$1 and l.status='active' and b.status='approved') as listings`, [universityId]);
  return r.rows[0] as { businesses: number; listings: number };
}
