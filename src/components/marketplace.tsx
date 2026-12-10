import Link from 'next/link';
import { searchListings, type ListingFilters } from '@/server/catalog';
import { parseRinggit } from '@/lib/money';
import { ListingTile } from './listing-card';
import { EmptyState, Pagination } from './ui';
import { ResponsiveDetails } from './responsive-details';

export type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export function parseFilters(universityId: string, sp: SP, fixedCategory?: string): ListingFilters {
  const type = one(sp.type);
  const sort = one(sp.sort);
  const avail = one(sp.availability);
  const min = parseRinggit(one(sp.min)), max = parseRinggit(one(sp.max));
  return {
    universityId,
    q: one(sp.q) || undefined,
    category: fixedCategory ?? (one(sp.category) || undefined),
    type: ['product', 'service_appointment', 'service_request'].includes(type) ? (type as ListingFilters['type']) : undefined,
    minPriceSen: min ?? undefined,
    maxPriceSen: max ?? undefined,
    minRating: Number(one(sp.rating)) || undefined,
    availability: ['in_stock', 'bookable', 'requests'].includes(avail) ? (avail as ListingFilters['availability']) : undefined,
    sort: ['relevance', 'newest', 'price_asc', 'price_desc', 'rating'].includes(sort) ? (sort as ListingFilters['sort']) : 'relevance',
    page: Math.max(1, Number(one(sp.page)) || 1),
    pageSize: 24,
  };
}

export async function MarketplaceResults({ basePath, sp, filters, categories, hideCategory = false }:
  { basePath: string; sp: SP; filters: ListingFilters; categories: { slug: string; name: string; n?: number }[]; hideCategory?: boolean }) {
  const res = await searchListings(filters);
  const hrefFor = (page: number) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === 'string' && v && k !== 'page') p.set(k, v);
    if (page > 1) p.set('page', String(page));
    const s = p.toString();
    return s ? `${basePath}?${s}` : basePath;
  };
  const active = ['q', 'type', 'min', 'max', 'rating', 'availability', ...(hideCategory ? [] : ['category'])].filter((k) => one(sp[k]));
  return (
    <div className="grid gap-10 lg:grid-cols-[15rem_1fr]">
      <form method="get" action={basePath} className="space-y-5 self-start lg:sticky lg:top-6" aria-label="Filter listings">
        <div>
          <label className="label" htmlFor="f-q">Search</label>
          <input id="f-q" name="q" type="search" defaultValue={one(sp.q)} className="input" placeholder="brownies, fade, tutor…" />
        </div>
        <ResponsiveDetails summary={`Filters${active.length ? ` (${active.length})` : ''}`} forceOpen={active.length > 1}>
        {!hideCategory && (
          <div>
            <label className="label" htmlFor="f-cat">Category</label>
            <select id="f-cat" name="category" defaultValue={one(sp.category)} className="input">
              <option value="">All categories</option>
              {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}{c.n !== undefined ? ` (${c.n})` : ''}</option>)}
            </select>
          </div>
        )}
        <fieldset>
          <legend className="label">Type</legend>
          <div className="space-y-1.5 text-[0.9375rem]">
            {[['', 'Everything'], ['product', 'Products'], ['service_appointment', 'Appointments'], ['service_request', 'Request a quote']].map(([v, l]) => (
              <label key={v} className="flex items-center gap-2"><input type="radio" name="type" value={v} defaultChecked={one(sp.type) === v} className="check" /> {l}</label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="label">Price (RM)</legend>
          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="f-min">Minimum price</label>
            <input id="f-min" name="min" inputMode="decimal" defaultValue={one(sp.min)} className="input" placeholder="Min" />
            <span aria-hidden="true">–</span>
            <label className="sr-only" htmlFor="f-max">Maximum price</label>
            <input id="f-max" name="max" inputMode="decimal" defaultValue={one(sp.max)} className="input" placeholder="Max" />
          </div>
        </fieldset>
        <div>
          <label className="label" htmlFor="f-av">Availability</label>
          <select id="f-av" name="availability" defaultValue={one(sp.availability)} className="input">
            <option value="">Any</option>
            <option value="in_stock">In stock now</option>
            <option value="bookable">Taking bookings</option>
            <option value="requests">Accepting requests</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="f-r">Seller rating</label>
          <select id="f-r" name="rating" defaultValue={one(sp.rating)} className="input">
            <option value="">Any rating</option>
            <option value="4">4★ and up</option>
            <option value="4.5">4.5★ and up</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="f-s">Sort by</label>
          <select id="f-s" name="sort" defaultValue={one(sp.sort) || 'relevance'} className="input">
            <option value="relevance">Most relevant</option>
            <option value="newest">Newest</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
            <option value="rating">Highest rated</option>
          </select>
        </div>
        </ResponsiveDetails>
        <div className="flex gap-2">
          <button className="btn btn-primary flex-1">Apply</button>
          {active.length > 0 && <Link href={basePath} className="btn btn-secondary">Clear</Link>}
        </div>
      </form>
      <div>
        <p className="mb-5 text-sm text-muted" aria-live="polite">
          {res.total} result{res.total === 1 ? '' : 's'}{filters.q ? ` for “${filters.q}”` : ''}
        </p>
        {res.items.length ? (
          <div className="grid grid-cols-2 gap-x-5 gap-y-10 md:grid-cols-3">
            {res.items.map((l, i) => <ListingTile key={l.id} l={l} priority={i < 3} />)}
          </div>
        ) : (
          <EmptyState title="Nothing matches yet" action={<Link href={basePath} className="btn btn-secondary">Clear filters</Link>}>
            Try a broader search, or check back — new student businesses open every week.
          </EmptyState>
        )}
        <Pagination page={res.page} hasMore={res.hasMore} makeHref={hrefFor} />
      </div>
    </div>
  );
}
