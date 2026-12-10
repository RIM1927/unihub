import Link from 'next/link';
import { browsingUniversity } from '@/lib/campus';
import { listUniversities } from '@/server/universities';
import { categoriesWithCounts, featuredBusinesses, searchListings, universityStats } from '@/server/catalog';
import { q } from '@/lib/db';
import { chooseCampus } from '@/actions/session';
import { ListingTile } from '@/components/listing-card';
import { Slot } from '@/components/media';
import { DemoTag } from '@/components/ui';
import { FounderStrip } from '@/components/founders';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const [campus, universities] = await Promise.all([browsingUniversity(), listUniversities()]);
  const [cats, popular, businesses, stats] = campus
    ? await Promise.all([categoriesWithCounts(campus.id), searchListings({ universityId: campus.id, sort: 'relevance', pageSize: 8 }), featuredBusinesses(campus.id, 5), universityStats(campus.id)])
    : [await q(`select slug, name, description, 0 as n from app.categories where is_active order by sort_order`).then((r) => r.rows), null, [], null];
  const perUni = (await q(`select u.slug, count(b.id)::int n from app.universities u left join app.seller_businesses b on b.university_id=u.id and b.status='approved' where u.is_active group by u.slug`)).rows;
  const counts = Object.fromEntries(perUni.map((r) => [r.slug, r.n]));

  return (
    <>
      {/* 1 — Opening: asymmetric, text-led, campus-first */}
      <section className="wrap grid gap-10 pb-16 pt-10 md:pt-16 lg:grid-cols-[1.35fr_1fr] lg:items-end">
        <div>
          <p className="eyebrow">Campus marketplace · Malaysia</p>
          <h1 className="display-xl mt-4 max-w-[12ch]">Big ideas. Right on campus.</h1>
          <p className="lede mt-6">
            Order brownies from the hostel kitchen, book a gel set two blocks away, or hire a tutor for Thursday night — from students who run real businesses on your campus.
          </p>
          <form action={chooseCampus} className="mt-8 flex max-w-xl flex-col gap-2 sm:flex-row">
            <label htmlFor="home-uni" className="sr-only">Your university</label>
            <select id="home-uni" name="university" className="input sm:flex-1" defaultValue={campus?.slug ?? ''} required>
              <option value="" disabled>Choose your university</option>
              {universities.map((u) => <option key={u.slug} value={u.slug}>{u.name}</option>)}
            </select>
            <button className="btn btn-primary">{campus ? 'Browse campus' : 'Start browsing'}</button>
          </form>
          <p className="hint mt-3">Browsing is open to everyone. Ordering, booking and selling need a verified student affiliation.</p>
        </div>
        <Slot name="homeHero" className="aspect-[4/5] max-h-[34rem] w-full lg:aspect-[4/5]" />
      </section>

      {/* 2 — What's on now (real listings from the selected campus) */}
      {campus && popular && (
        <section className="wrap" aria-labelledby="now">
          <div className="rule-top flex items-baseline justify-between gap-4 pt-4">
            <h2 id="now" className="text-2xl md:text-3xl">On {campus.short_name} right now</h2>
            <Link href={`/campus/${campus.slug}`} className="btn btn-quiet">All {stats?.listings ?? ''} listings →</Link>
          </div>
          {popular.items.length ? (
            <div className="mt-6 grid grid-cols-2 gap-x-5 gap-y-10 md:grid-cols-4">
              {popular.items.map((l, i) => <ListingTile key={l.id} l={l} priority={i < 4} />)}
            </div>
          ) : (
            <p className="mt-6 max-w-xl text-muted">No businesses have opened on {campus.name} yet. <Link href="/become-a-seller" className="link">Be the first seller here.</Link></p>
          )}
        </section>
      )}

      {/* 3 — Category index as a typographic table of contents */}
      <section className="wrap mt-24" aria-labelledby="cats">
        <div className="grid gap-10 lg:grid-cols-[1fr_2fr]">
          <div>
            <p className="eyebrow">Index</p>
            <h2 id="cats" className="display-l mt-3">Twelve ways students earn on campus.</h2>
            <p className="mt-4 max-w-sm text-muted">Products you collect, appointments you book, and custom jobs you request with a quote first.</p>
          </div>
          <ol className="grid border-t-2 border-navy sm:grid-cols-2 sm:gap-x-10">
            {cats.map((c: { slug: string; name: string; description: string; n: number }, i: number) => (
              <li key={c.slug} className="border-b border-line">
                <Link href={campus ? `/campus/${campus.slug}?category=${c.slug}` : '/campuses'} className="group flex items-baseline gap-4 py-4">
                  <span className="font-display text-sm text-muted tabular">{String(i + 1).padStart(2, '0')}</span>
                  <span className="flex-1">
                    <span className="font-display text-xl font-semibold text-navy group-hover:underline underline-offset-4">{c.name}</span>
                    <span className="block text-sm text-muted">{c.description}</span>
                  </span>
                  {campus && <span className="text-sm text-muted tabular">{c.n}</span>}
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 4 — Student businesses */}
      {campus && businesses.length > 0 && (
        <section className="wrap mt-24" aria-labelledby="biz">
          <div className="rule-top pt-4"><h2 id="biz" className="text-2xl md:text-3xl">Student businesses on {campus.short_name}</h2></div>
          <ul className="mt-2">
            {businesses.map((b) => (
              <li key={b.id} className="border-b border-line">
                <Link href={`/campus/${b.university_slug}/${b.slug}`} className="group grid gap-2 py-5 md:grid-cols-[2fr_3fr_auto] md:items-baseline md:gap-8">
                  <span className="font-display text-2xl font-semibold text-navy group-hover:underline underline-offset-4 md:text-3xl">{b.name}</span>
                  <span className="text-muted line-clamp-2">{b.description}</span>
                  <span className="flex items-center gap-3 text-sm text-muted">
                    {b.category_name} · {b.listing_count} listing{b.listing_count === 1 ? '' : 's'}{b.rating_avg ? ` · ★ ${b.rating_avg}` : ''}
                    {b.is_synthetic && <DemoTag />}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 5 — How it works: a numbered strip with a different rhythm */}
      <section className="mt-24 bg-steel py-20" aria-labelledby="how">
        <div className="wrap">
          <h2 id="how" className="display-l max-w-[18ch]">From group chat to one clear order.</h2>
          <ol className="mt-12 grid gap-10 md:grid-cols-3">
            {[
              ['Find it on your campus', 'Search by category, price or availability. Every seller is a student at your university.'],
              ['Order, book or request', 'Products go to a cart. Services show real open slots. Custom jobs get a written quote before you commit.'],
              ['Pay the seller, both confirm', 'Pay cash at pickup or scan the seller’s own DuitNow QR. The seller confirms receipt, and the record stays in UniHub.'],
            ].map(([t, d], i) => (
              <li key={t} className="border-t-2 border-navy pt-4">
                <span className="font-display text-6xl font-semibold text-navy/25 tabular">{i + 1}</span>
                <h3 className="mt-2 text-xl">{t}</h3>
                <p className="mt-2 text-[0.9375rem]">{d}</p>
              </li>
            ))}
          </ol>
          <Link href="/how-it-works" className="btn btn-secondary mt-10">How UniHub works in detail</Link>
        </div>
      </section>

      {/* 6 — Seller story + Become a seller (navy band, split) */}
      <section className="bg-navy text-steel" aria-labelledby="sell">
        <div className="wrap grid gap-12 py-20 lg:grid-cols-2 lg:items-center">
          <Slot name="homeStory" className="aspect-[5/4] w-full" />
          <div>
            <p className="eyebrow !text-steel/70">For student entrepreneurs</p>
            <h2 id="sell" className="display-l mt-3 !text-ivory">Run the business, not the spreadsheet.</h2>
            <p className="mt-5 max-w-lg text-[1.0625rem] leading-relaxed">
              One storefront for your menu or services. Orders arrive with pickup details, bookings land in a calendar that can’t double-book, and every payment you confirm builds a sales record you can export.
            </p>
            <ul className="mt-6 grid max-w-lg gap-2 text-[0.9375rem] text-ivory sm:grid-cols-2">
              {['Stock that can’t oversell', 'Working hours and breaks', 'Cash and DuitNow QR records', 'Sales and earnings reports'].map((x) => (
                <li key={x} className="border-l-2 border-steel/40 pl-3">{x}</li>
              ))}
            </ul>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/become-a-seller" className="btn btn-light">Become a seller</Link>
              <Link href="/studio" className="btn btn-quiet !text-ivory">Open Business Studio</Link>
            </div>
          </div>
        </div>
      </section>

      {/* 7 — Trust: definitions, not badges */}
      <section className="wrap mt-24 grid gap-10 lg:grid-cols-[1fr_1fr_1fr]" aria-labelledby="trust">
        <div>
          <p className="eyebrow">Trust</p>
          <h2 id="trust" className="mt-3 text-3xl">What the labels mean.</h2>
        </div>
        <div className="border-t-2 border-navy pt-4">
          <span className="tag tag-ok">✓ Verified student</span>
          <p className="mt-3 text-[0.9375rem]">The person confirmed an address on their university’s email domain, or a moderator checked their student document. It says who they are, not how good their brownies are.</p>
        </div>
        <div className="border-t-2 border-navy pt-4">
          <span className="tag tag-solid">✓ Verified business</span>
          <p className="mt-3 text-[0.9375rem]">A UniHub moderator reviewed the business and its listings. Reviews come only from completed orders and bookings — one per transaction.</p>
        </div>
        <p className="notice lg:col-span-3">UniHub does not hold money. Payments go straight to the seller in cash or through the seller’s own DuitNow QR. A screenshot is not proof of payment: an order is marked paid only when the seller confirms it.</p>
      </section>

      {/* 8 — Campus communities */}
      <section className="wrap mt-24" aria-labelledby="campuses">
        <div className="rule-top flex flex-col gap-2 pt-4 md:flex-row md:items-baseline md:justify-between">
          <h2 id="campuses" className="text-2xl md:text-3xl">Campus communities</h2>
          <p className="text-sm text-muted">Directory only — no university partnership or endorsement is implied.</p>
        </div>
        <ul className="mt-4 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
          {universities.map((u) => (
            <li key={u.slug} className="border-b border-line">
              <form action={chooseCampus}>
                <input type="hidden" name="university" value={u.slug} />
                <button className="group flex w-full items-baseline justify-between gap-4 py-3 text-left">
                  <span><span className="font-semibold text-navy group-hover:underline underline-offset-4">{u.name}</span> <span className="text-sm text-muted">{u.short_name}</span></span>
                  <span className="text-sm text-muted tabular">{counts[u.slug] ?? 0} businesses</span>
                </button>
              </form>
            </li>
          ))}
        </ul>
      </section>

      <FounderStrip />
    </>
  );
}
