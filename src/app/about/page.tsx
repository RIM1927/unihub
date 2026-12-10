import Link from 'next/link';
import { q } from '@/lib/db';
import { Slot } from '@/components/media';
import { FounderGrid, getFounders } from '@/components/founders';
import { formatDate } from '@/lib/time';

export const metadata = { title: 'About UniHub' };

export default async function About() {
  const [{ founders, preview }, journey] = await Promise.all([
    getFounders(),
    q(`select * from app.hackathon_entries where is_published order by sort_order, event_date nulls last`).then((r) => r.rows),
  ]);
  return (
    <>
      <section className="wrap grid gap-10 py-12 lg:grid-cols-[1.3fr_1fr] lg:items-end">
        <div>
          <p className="eyebrow">About UniHub</p>
          <h1 className="display-xl mt-4 max-w-[14ch]">Campus business deserves better than a group chat.</h1>
        </div>
        <p className="lede">UniHub connects student entrepreneurs with the students around them — and gives both sides a clear record of what was ordered, booked and paid.</p>
      </section>

      <section className="wrap grid gap-12 border-t-2 border-navy pt-10 lg:grid-cols-[1fr_1.2fr]">
        <Slot name="aboutStory" className="aspect-[4/5] w-full max-h-[32rem]" />
        <div className="space-y-6 text-[1.0625rem] leading-relaxed">
          <h2 className="text-3xl">The problem we keep seeing</h2>
          <p>On most Malaysian campuses, student businesses run on WhatsApp groups and Instagram stories. Menus get buried under 200 messages. Appointment slots are agreed in DMs and double-booked. Payments are a screenshot and a hope. When something goes wrong, there’s no record to point to.</p>
          <p>That’s a lot of friction for people who are already juggling lectures, assignments and a business. And it makes it hard for buyers to discover who sells what, two blocks away.</p>
          <h2 className="pt-4 text-3xl">What UniHub does</h2>
          <ul className="space-y-3">
            <li className="border-l-2 border-navy pl-4"><strong>Discovery.</strong> Every student business on a campus, searchable by category, price and availability.</li>
            <li className="border-l-2 border-navy pl-4"><strong>Three ways to buy.</strong> Products through a cart, services through real appointment slots, and custom work through quotes.</li>
            <li className="border-l-2 border-navy pl-4"><strong>Honest payments.</strong> Cash or the seller’s own DuitNow QR — paid directly to the seller and confirmed by them. UniHub never holds the money.</li>
            <li className="border-l-2 border-navy pl-4"><strong>Tools for sellers.</strong> Orders, bookings, stock, earnings and exports in one Business Studio.</li>
          </ul>
          <div className="grid gap-6 border-t border-line pt-6 sm:grid-cols-2">
            <div><p className="eyebrow">Mission</p><p className="mt-2">Make campus commerce more accessible, organised, trustworthy and convenient for student entrepreneurs.</p></div>
            <div><p className="eyebrow">Vision</p><p className="mt-2">A student-powered marketplace connecting university communities across Malaysia.</p></div>
          </div>
        </div>
      </section>

      <section id="founders" className="wrap mt-24" aria-labelledby="founders-h">
        <div className="rule-top flex flex-wrap items-baseline justify-between gap-2 pt-4">
          <h2 id="founders-h" className="display-l">Meet the founders</h2>
          <Link href="/founders" className="btn btn-quiet">Founders page →</Link>
        </div>
        <div className="mt-8">
          {founders.length ? <FounderGrid founders={founders} preview={preview} /> : <p className="text-muted">Founder profiles will appear here once they are confirmed.</p>}
        </div>
      </section>

      <section className="wrap mt-24" aria-labelledby="origin">
        <div className="grid gap-10 lg:grid-cols-[1fr_2fr]">
          <div><p className="eyebrow">Origin</p><h2 id="origin" className="display-l mt-3">Started as a student hackathon project.</h2></div>
          {journey.length ? (
            <ol className="border-t-2 border-navy">
              {journey.map((j) => (
                <li key={j.id} className="grid gap-2 border-b border-line py-5 md:grid-cols-[10rem_1fr]">
                  <span className="text-sm text-muted">{j.event_date ? formatDate(`${j.event_date}T12:00:00+08:00`) : ''}</span>
                  <div>
                    <p className="font-display text-xl font-semibold text-navy">{j.hackathon_name ?? 'Hackathon'}</p>
                    {j.motivation && <p className="mt-2">{j.motivation}</p>}
                    {j.journey && <p className="mt-2">{j.journey}</p>}
                    {j.achievement && <p className="mt-2">{j.achievement}</p>}
                    {j.award && j.award_verified && <p className="mt-2"><span className="tag tag-ok">✓ {j.award}</span> {j.verification_source_url && <a className="link text-sm" href={j.verification_source_url} target="_blank" rel="noopener noreferrer">Source</a>}</p>}
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="max-w-xl text-[1.0625rem] text-muted">UniHub began as a team project at a student hackathon. The event details, team story and any results will be published here once the founders have confirmed them — we don’t publish awards without a verifiable source.</p>
          )}
        </div>
      </section>
    </>
  );
}
