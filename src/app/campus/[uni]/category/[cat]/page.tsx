import { notFound } from 'next/navigation';
import Link from 'next/link';
import { universityBySlug } from '@/server/universities';
import { categoriesWithCounts } from '@/server/catalog';
import { MarketplaceResults, parseFilters, type SP } from '@/components/marketplace';
import { Slot } from '@/components/media';

const CAMPAIGN: Record<string, 'campaignFood' | 'campaignBeauty'> = { 'food-snacks': 'campaignFood', 'beauty-nails': 'campaignBeauty' };

export default async function CategoryPage({ params, searchParams }: { params: Promise<{ uni: string; cat: string }>; searchParams: Promise<SP> }) {
  const [{ uni, cat }, sp] = await Promise.all([params, searchParams]);
  const u = await universityBySlug(uni);
  if (!u || !u.is_active) notFound();
  const cats = await categoriesWithCounts(u.id);
  const c = cats.find((x) => x.slug === cat);
  if (!c) notFound();
  const campaign = CAMPAIGN[cat];
  return (
    <div className="wrap py-10">
      <nav aria-label="Breadcrumb" className="mb-4 text-sm text-muted"><Link href={`/campus/${u.slug}`} className="link">{u.short_name}</Link> / {c.name}</nav>
      <header className={`mb-10 grid gap-8 border-b-2 border-navy pb-8 ${campaign ? 'lg:grid-cols-[1.2fr_1fr] lg:items-end' : ''}`}>
        <div>
          <p className="eyebrow">Category · {c.n} listing{c.n === 1 ? '' : 's'}</p>
          <h1 className="display-l mt-2">{c.name}</h1>
          <p className="lede mt-3">{c.description}</p>
        </div>
        {campaign && <Slot name={campaign} className="aspect-[16/10] w-full" />}
      </header>
      <MarketplaceResults basePath={`/campus/${u.slug}/category/${cat}`} sp={sp} filters={parseFilters(u.id, sp, cat)} categories={cats} hideCategory />
    </div>
  );
}
