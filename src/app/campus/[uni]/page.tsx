import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { universityBySlug } from '@/server/universities';
import { categoriesWithCounts, universityStats } from '@/server/catalog';
import { MarketplaceResults, parseFilters, type SP } from '@/components/marketplace';
import { chooseCampus } from '@/actions/session';

export async function generateMetadata({ params }: { params: Promise<{ uni: string }> }): Promise<Metadata> {
  const u = await universityBySlug((await params).uni);
  return { title: u ? `${u.short_name} marketplace` : 'Marketplace' };
}

export default async function CampusMarketplace({ params, searchParams }: { params: Promise<{ uni: string }>; searchParams: Promise<SP> }) {
  const [{ uni }, sp] = await Promise.all([params, searchParams]);
  const u = await universityBySlug(uni);
  if (!u || !u.is_active) notFound();
  const [cats, stats] = await Promise.all([categoriesWithCounts(u.id), universityStats(u.id)]);
  return (
    <div className="wrap py-10">
      <header className="mb-10 grid gap-6 border-b-2 border-navy pb-6 md:grid-cols-[1fr_auto] md:items-end">
        <div>
          <p className="eyebrow">{u.state ? `${u.state} · ` : ''}Campus marketplace</p>
          <h1 className="display-l mt-2">{u.name}</h1>
          <p className="mt-3 text-muted">{stats.businesses} student business{stats.businesses === 1 ? '' : 'es'} · {stats.listings} active listing{stats.listings === 1 ? '' : 's'}</p>
        </div>
        <form action={chooseCampus} className="flex gap-2">
          <input type="hidden" name="next" value={`/campus/${u.slug}`} />
          <input type="hidden" name="university" value={u.slug} />
          <button className="btn btn-secondary btn-sm">Make this my campus</button>
        </form>
      </header>
      {!u.public_browsing && <p className="notice mb-6">Listings at this university are visible to verified members only.</p>}
      <MarketplaceResults basePath={`/campus/${u.slug}`} sp={sp} filters={parseFilters(u.id, sp)} categories={cats} />
    </div>
  );
}
