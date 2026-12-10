import Link from 'next/link';
import type { ListingCard as Card } from '@/server/catalog';
import { Price, DemoTag } from './ui';
import { MediaImage } from './media';

const PLATE: Record<string, string> = {
  product: 'border-line bg-steel text-navy group-hover:bg-[#d3deec]',
  service_appointment: 'border-navy bg-navy text-steel group-hover:bg-navy-hover',
  service_request: 'border-line-strong bg-ivory text-navy group-hover:bg-white',
};
function plateFact(l: Card): string {
  if (l.type === 'service_appointment') return l.duration_minutes ? `${l.duration_minutes} min` : 'Book';
  if (l.type === 'service_request') return l.price_note ?? 'Quote';
  return l.in_stock === false ? 'Sold out' : l.base_price_sen !== null ? `RM ${Math.floor(l.base_price_sen / 100)}` : '—';
}
const TYPE_LABEL: Record<string, string> = { product: 'Product', service_appointment: 'Book a slot', service_request: 'Request a quote' };

/** Listing tile. Without a seller photo it uses a typographic plate showing the category — never a stock image. */
export function ListingTile({ l, priority = false }: { l: Card; priority?: boolean }) {
  const href = `/campus/${l.university_slug}/${l.business_slug}/${l.slug}`;
  return (
    <article className="group relative flex flex-col">
      {l.image_id ? (
        <div className="aspect-[4/5] overflow-hidden border border-line bg-steel">
          <MediaImage id={l.image_id} alt={l.title} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]" />
        </div>
      ) : (
        /* No seller photo yet: a typographic tile carrying a real fact about the listing (never a stock image). */
        <div aria-hidden="true" className={`flex aspect-[5/4] flex-col justify-between border p-4 transition-colors ${PLATE[l.type]}`}>
          <span className="eyebrow !text-current opacity-75">{l.category_name}</span>
          <span className="font-display text-[clamp(1.75rem,1.2rem+1.6vw,2.6rem)] font-semibold leading-none tracking-[-0.035em] tabular">{plateFact(l)}</span>
        </div>
      )}
      <div className="mt-3 flex items-start justify-between gap-3">
        <h3 className="text-[1.0625rem] font-semibold leading-snug">
          <Link href={href} className="after:absolute after:inset-0 focus-visible:outline-none" prefetch={priority}>{l.title}</Link>
        </h3>
        <Price sen={l.base_price_sen} className="shrink-0 font-bold text-navy" />
      </div>
      <p className="mt-0.5 text-sm text-muted">{l.business_name}</p>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.8125rem] text-muted">
        <span>{TYPE_LABEL[l.type]}{l.duration_minutes ? ` · ${l.duration_minutes} min` : ''}</span>
        {l.rating_count > 0 && <span aria-label={`Rated ${l.rating_avg} out of 5 from ${l.rating_count} reviews`}>★ {Number(l.rating_avg).toFixed(1)} ({l.rating_count})</span>}
        {l.in_stock === false && <span className="font-semibold text-danger">Sold out</span>}
        {l.is_synthetic && <DemoTag />}
      </div>
    </article>
  );
}
