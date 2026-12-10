import Link from 'next/link';
import type { ListingCard as Card } from '@/server/catalog';
import { Price, DemoTag } from './ui';
import { MediaImage } from './media';

const TYPE_LABEL: Record<string, string> = { product: 'Product', service_appointment: 'Book a slot', service_request: 'Request a quote' };

/** Listing tile. Without a seller photo it uses a typographic plate showing the category — never a stock image. */
export function ListingTile({ l, priority = false }: { l: Card; priority?: boolean }) {
  const href = `/campus/${l.university_slug}/${l.business_slug}/${l.slug}`;
  return (
    <article className="group relative flex flex-col">
      <div className="aspect-[4/5] overflow-hidden border border-line bg-steel">
        {l.image_id ? (
          <MediaImage id={l.image_id} alt={l.title} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]" />
        ) : (
          <div className="plate h-full p-4" aria-hidden="true">
            <span className="eyebrow !text-navy-soft">{l.category_name}</span>
            <span className="font-display text-[1.65rem] font-semibold leading-[1] tracking-[-0.03em] text-navy line-clamp-4">{l.title}</span>
          </div>
        )}
      </div>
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
