import Link from 'next/link';
import { Slot } from '@/components/media';
import { bpsToPercent } from '@/lib/money';
import { q } from '@/lib/db';

export const metadata = { title: 'Become a seller' };

export default async function BecomeSeller() {
  const live = (await q(`select rate_bps from app.commission_policies where not is_synthetic and effective_from <= now() and (effective_to is null or effective_to > now()) and university_id is null and category_id is null order by effective_from desc limit 1`)).rows[0];
  return (
    <>
      <section className="bg-navy text-steel">
        <div className="wrap grid gap-10 py-16 lg:grid-cols-[1.2fr_1fr] lg:items-center">
          <div>
            <p className="eyebrow !text-steel/70">Sell on UniHub</p>
            <h1 className="display-xl mt-4 max-w-[13ch] !text-ivory">Your campus is already your market.</h1>
            <p className="mt-6 max-w-xl text-[1.125rem] leading-relaxed">Open a storefront for your brownies, nail sets, fades, tutoring or crochet. Take orders and bookings without losing them in chat, and keep a record of every ringgit you earn.</p>
            <div className="mt-8 flex flex-wrap gap-3"><Link href="/studio" className="btn btn-light">Open your storefront</Link><Link href="/how-it-works" className="btn btn-quiet !text-ivory">How it works</Link></div>
          </div>
          <Slot name="sellerHero" className="aspect-[4/5] w-full max-h-[30rem]" />
        </div>
      </section>

      <section className="wrap mt-20 grid gap-12 lg:grid-cols-[1fr_2fr]">
        <div><p className="eyebrow">Getting started</p><h2 className="display-l mt-3">Live in an afternoon.</h2></div>
        <ol className="grid gap-x-10 border-t-2 border-navy sm:grid-cols-2">
          {[
            ['Verify you’re a student', 'Use your university email or upload a student ID. One account works for buying and selling.'],
            ['Set up your storefront', 'Name, description, pickup points, delivery option, and how you accept payment (cash and/or your own DuitNow QR).'],
            ['Add what you sell', 'Products with options and stock, appointment services with duration, or quote-based custom work.'],
            ['Submit for review', 'A campus moderator checks your business. Once approved, your storefront and listings go live.'],
          ].map(([t, d], i) => (
            <li key={t} className="border-b border-line py-5"><span className="font-display text-sm text-muted tabular">{String(i + 1).padStart(2, '0')}</span><h3 className="mt-1 text-xl">{t}</h3><p className="mt-1 text-[0.9375rem]">{d}</p></li>
          ))}
        </ol>
      </section>

      <section className="wrap mt-20 grid gap-10 lg:grid-cols-3">
        {[
          ['Orders without chaos', 'Every order arrives with items, quantity, pickup point or delivery address. Accept, prepare, mark ready, complete — the buyer sees each step.'],
          ['A calendar that can’t double-book', 'Set working hours, breaks and blocked dates. Buyers only see real open slots, and the database refuses overlapping bookings.'],
          ['Know your numbers', 'Sales, net earnings, best sellers and cancellation rates — calculated from your actual transactions. Export to CSV any time.'],
        ].map(([t, d]) => <div key={t} className="border-t-2 border-navy pt-4"><h3 className="text-xl">{t}</h3><p className="mt-2 text-[0.9375rem]">{d}</p></div>)}
      </section>

      <section className="wrap mt-20">
        <div className="panel panel-pad grid gap-6 md:grid-cols-[1fr_2fr]">
          <h2 className="text-2xl">Fees, plainly</h2>
          <div className="space-y-3 text-[0.9375rem]">
            {live ? <p>UniHub charges a commission of <strong>{bpsToPercent(live.rate_bps)}</strong> on each completed, paid transaction (excluding your delivery fee).</p>
              : <p>UniHub will charge a commission on each completed, paid transaction. <strong>The rate has not been set yet</strong> and will be published here before it applies to anyone.</p>}
            <p>Because buyers pay you directly in cash or through your own DuitNow QR, UniHub never deducts anything from your money. Instead, Business Studio shows the commission you owe, and you settle it with UniHub with a payment reference. Refunds reduce the commission automatically.</p>
            <p className="text-muted">You’re responsible for your own products, food safety and any registration your business needs. See the <Link className="link" href="/community-guidelines">Community Guidelines</Link> for what can’t be sold.</p>
          </div>
        </div>
      </section>
    </>
  );
}
