import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { listingDetail, relatedListings } from '@/server/catalog';
import { slotsFor } from '@/server/bookings';
import { read, q } from '@/lib/db';
import { getActor } from '@/lib/session';
import { transactBlocker } from '@/lib/campus';
import { addDays, formatDate, localDateOf, formatDateTime } from '@/lib/time';
import { formatRM } from '@/lib/money';
import { ActionForm, ActionButton, SubmitButton } from '@/components/forms';
import { addToCartAction, bookAction, favouriteAction, reportAction, requestAction, startConversation } from '@/actions/buyer';
import { DemoTag, Price, VerifiedBadges } from '@/components/ui';
import { MediaImage } from '@/components/media';
import { ListingTile } from '@/components/listing-card';
import { TransactGate } from '@/components/gate';
import { REPORT_REASONS } from '@/server/reports';

type P = { uni: string; biz: string; listing: string };
export async function generateMetadata({ params }: { params: Promise<P> }): Promise<Metadata> {
  const p = await params;
  const d = await listingDetail(p.uni, p.biz, p.listing);
  return { title: d ? `${d.listing.title} · ${d.listing.business_name}` : 'Listing', description: d?.listing.description?.slice(0, 150) };
}

export default async function ListingPage({ params, searchParams }: { params: Promise<P>; searchParams: Promise<{ date?: string }> }) {
  const [p, sp] = await Promise.all([params, searchParams]);
  const d = await listingDetail(p.uni, p.biz, p.listing);
  if (!d) notFound();
  const { listing: l, variants, media, reviews, pickupPoints } = d;
  const actor = await getActor();
  const isOwner = !!actor?.businesses.some((b) => b.id === l.business_id);
  if ((l.status !== 'active' || l.business_status !== 'approved') && !isOwner) notFound();
  const here = `/campus/${p.uni}/${p.biz}/${p.listing}`;
  const blocker = await transactBlocker(l.university_id);
  const today = localDateOf(new Date());
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : today;
  const slots = l.type === 'service_appointment' ? await read({}, (db) => slotsFor(db, l.id, date)) : [];
  const [related, fav] = await Promise.all([
    relatedListings(l.university_id, l.category_slug, l.id),
    actor ? q(`select 1 from app.favourites where user_id=$1 and listing_id=$2`, [actor.id, l.id]).then((r) => !!r.rowCount) : false,
  ]);
  if (actor) await q(`insert into app.recently_viewed (user_id, listing_id) values ($1,$2) on conflict (user_id, listing_id) do update set viewed_at=now()`, [actor.id, l.id]);
  const ownerVerified = (await q(`select exists (select 1 from app.seller_businesses b join app.university_memberships m on m.user_id=b.owner_id and m.university_id=b.university_id and m.status='approved' where b.id=$1) v`, [l.business_id])).rows[0].v;
  const payOptions = [l.accepts_cash && ['cash', 'Cash to the seller'], l.accepts_duitnow && l.has_qr && ['duitnow_qr_direct', 'DuitNow QR (seller’s own)']].filter(Boolean) as [string, string][];

  return (
    <div className="wrap py-8">
      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-muted">
        <Link href={`/campus/${p.uni}`} className="link">{l.short_name}</Link> / <Link href={`/campus/${p.uni}/category/${l.category_slug}`} className="link">{l.category_name}</Link> / <Link href={`/campus/${p.uni}/${p.biz}`} className="link">{l.business_name}</Link>
      </nav>
      {l.is_synthetic && <p className="notice notice-warn mb-6">This is a synthetic demonstration listing for development and testing. It is not a real business.</p>}
      {isOwner && l.status !== 'active' && <p className="notice mb-6">Preview: this listing is {l.status} and not visible to buyers.</p>}

      <div className="grid gap-10 lg:grid-cols-[1.15fr_1fr]">
        {/* Gallery */}
        <div>
          {media.length ? (
            <div className="grid gap-3">
              {media.map((m: { id: string; mime_type: string; alt_text: string | null }, i: number) =>
                m.mime_type.startsWith('video/') ? (
                  <video key={m.id} controls muted playsInline preload="metadata" className="w-full bg-navy" aria-label={m.alt_text ?? l.title}><source src={`/media/${m.id}`} type={m.mime_type} /></video>
                ) : (
                  <MediaImage key={m.id} id={m.id} alt={m.alt_text ?? `${l.title}, photo ${i + 1}`} className="w-full border border-line object-cover" />
                ))}
            </div>
          ) : (
            <div className={`flex aspect-[16/11] w-full flex-col justify-between border p-6 ${l.type === 'service_appointment' ? 'border-navy bg-navy text-steel' : 'border-line bg-steel text-navy'}`} role="img" aria-label="The seller has not uploaded photos yet">
              <span className="eyebrow !text-current opacity-75">{l.category_name} · photos not uploaded yet</span>
              <span className="font-display text-[clamp(2.5rem,1.5rem+4vw,5rem)] font-semibold leading-none tracking-[-0.04em] tabular">
                {l.type === 'service_appointment' ? `${l.duration_minutes} min` : l.type === 'service_request' ? (l.price_note ?? 'Quote') : formatRM(l.base_price_sen)}
              </span>
            </div>
          )}
        </div>

        {/* Purchase panel */}
        <div className="lg:sticky lg:top-6 lg:self-start">
          <p className="eyebrow">{l.type === 'product' ? 'Product' : l.type === 'service_appointment' ? 'Appointment' : 'Request a quote'}</p>
          <h1 className="mt-2 text-3xl md:text-4xl">{l.title}</h1>
          <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-2">
            <Price sen={l.base_price_sen} className="font-display text-2xl font-semibold text-navy" />
            {l.type === 'product' && variants.length > 1 && <span className="text-sm text-muted">from</span>}
            {l.price_note && <span className="text-sm text-muted">{l.price_note}</span>}
            {l.rating_count > 0 && <span className="text-sm">★ {Number(l.rating_avg).toFixed(1)} · {l.rating_count} review{l.rating_count === 1 ? '' : 's'}</span>}
          </div>
          <p className="mt-5 whitespace-pre-line">{l.description}</p>

          <div className="mt-6 border-t-2 border-navy pt-5">
            {isOwner ? (
              <p className="notice">This is your listing. <Link className="link" href={`/studio/listings/${l.id}`}>Edit in Business Studio</Link></p>
            ) : blocker ? (
              <TransactGate reason={blocker} universityName={l.university_name} next={here} />
            ) : l.type === 'product' ? (
              <ActionForm action={addToCartAction} className="space-y-4" successNode={<span>Added. <Link className="link" href="/cart">Go to cart →</Link></span>}>
                <fieldset>
                  <legend className="label">Option</legend>
                  <div className="space-y-2">
                    {variants.map((v: { id: string; name: string; price_sen: number; on_hand: number }, i: number) => (
                      <label key={v.id} className={`flex items-center justify-between gap-3 border px-3 py-2.5 ${v.on_hand > 0 ? 'border-line-strong bg-white' : 'border-line text-muted'}`}>
                        <span className="flex items-center gap-2.5">
                          <input type="radio" name="variantId" value={v.id} required defaultChecked={i === 0 && v.on_hand > 0} disabled={v.on_hand <= 0} className="check" />
                          {v.name}
                        </span>
                        <span className="text-sm tabular">{formatRM(v.price_sen)} · {v.on_hand > 0 ? `${v.on_hand} left` : 'Sold out'}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="flex items-end gap-3">
                  <div className="w-24"><label className="label" htmlFor="qty">Quantity</label><input id="qty" name="quantity" type="number" min={1} max={20} defaultValue={1} className="input" /></div>
                  <SubmitButton className="btn btn-primary flex-1" pendingText="Adding…">Add to cart</SubmitButton>
                </div>
              </ActionForm>
            ) : l.type === 'service_appointment' ? (
              <div className="space-y-4">
                <form method="get" className="flex items-end gap-2">
                  <div className="flex-1"><label className="label" htmlFor="date">Date</label><input id="date" name="date" type="date" min={today} max={addDays(today, 60)} defaultValue={date} className="input" /></div>
                  <button className="btn btn-secondary">Show times</button>
                </form>
                <p className="text-sm text-muted">{l.duration_minutes} minutes{l.location_label ? ` · ${l.location_label}` : ''}{l.requires_approval ? ' · the seller approves each request' : ' · instant confirmation'}</p>
                {slots.length ? (
                  <ActionForm action={bookAction} className="space-y-4">
                    <input type="hidden" name="listingId" value={l.id} />
                    <fieldset>
                      <legend className="label">Available on {formatDate(`${date}T12:00:00+08:00`)}</legend>
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                        {slots.map((s, i) => (
                          <label key={s.start.toISOString()} className="relative">
                            <input type="radio" name="startsAt" value={s.start.toISOString()} required defaultChecked={i === 0} className="peer sr-only" />
                            <span className="block cursor-pointer border border-line-strong bg-white py-2 text-center text-sm font-semibold tabular peer-checked:border-navy peer-checked:bg-navy peer-checked:text-ivory peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-navy">{s.label}</span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <PayChoice options={payOptions} />
                    <div><label className="label" htmlFor="note">Note for the seller (optional)</label><textarea id="note" name="note" maxLength={500} className="input !min-h-20" placeholder="Design idea, allergies, anything they should know" /></div>
                    <SubmitButton className="btn btn-primary w-full" pendingText="Booking…">{l.requires_approval ? 'Request this slot' : 'Book this slot'}</SubmitButton>
                    <p className="hint">Free cancellation until {Math.round(l.booking_cancel_cutoff_minutes / 60)} hours before your appointment.</p>
                  </ActionForm>
                ) : (
                  <p className="notice">No open times on this date. Try another day.</p>
                )}
              </div>
            ) : (
              <ActionForm action={requestAction}>
                <input type="hidden" name="listingId" value={l.id} />
                <div><label className="label" htmlFor="details">What do you need?</label><textarea id="details" name="details" required minLength={10} maxLength={2000} className="input" placeholder="Size, quantity, colours, deadline, pickup or delivery…" /></div>
                <div><label className="label" htmlFor="neededBy">Needed by (optional)</label><input id="neededBy" name="neededBy" type="date" min={today} className="input" /></div>
                <SubmitButton className="btn btn-primary w-full" pendingText="Sending…">Ask for a quote</SubmitButton>
                <p className="hint">You won’t pay anything until you accept the seller’s quote.</p>
              </ActionForm>
            )}
          </div>

          {/* Fulfilment & payment facts */}
          <dl className="mt-6 grid gap-3 border-t border-line pt-5 text-[0.9375rem]">
            {l.type !== 'service_appointment' && (
              <div><dt className="font-semibold">Pickup &amp; delivery</dt>
                <dd className="text-muted">{[l.offers_pickup && pickupPoints.length ? `Pickup at ${pickupPoints.map((x: { label: string }) => x.label).join(' or ')}` : null, l.offers_delivery ? `Seller delivers on campus (${l.delivery_fee_sen ? formatRM(l.delivery_fee_sen) : 'free'})${l.delivery_note ? ` — ${l.delivery_note}` : ''}` : null].filter(Boolean).join('. ') || 'Arranged with the seller.'}</dd></div>
            )}
            <div><dt className="font-semibold">Payment</dt><dd className="text-muted">{payOptions.map((x) => x[1]).join(' or ') || 'Not set up yet'}. Paid directly to the seller — UniHub does not hold money.</dd></div>
          </dl>

          {/* Seller */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
            <div>
              <Link href={`/campus/${p.uni}/${p.biz}`} className="font-display text-lg font-semibold text-navy hover:underline underline-offset-4">{l.business_name}</Link>
              <div className="mt-1 flex flex-wrap items-center gap-2"><VerifiedBadges verifiedStudent={ownerVerified} verifiedBusiness={l.verified_business} />{l.business_synthetic && <DemoTag />}</div>
            </div>
            <div className="flex gap-2">
              {actor && !isOwner && !blocker && (
                <form action={startConversation}><input type="hidden" name="businessId" value={l.business_id} /><input type="hidden" name="listingId" value={l.id} /><button className="btn btn-secondary btn-sm">Message seller</button></form>
              )}
              {actor && !isOwner && <ActionButton action={favouriteAction} fields={{ listingId: l.id }} label={fav ? '♥ Saved' : '♡ Save'} className="btn btn-secondary btn-sm" />}
            </div>
          </div>
          {actor && !isOwner && (
            <details className="mt-4 text-sm">
              <summary className="cursor-pointer text-muted underline underline-offset-4">Report this listing</summary>
              <ActionForm action={reportAction} className="mt-3 space-y-3" resetOnSuccess>
                <input type="hidden" name="targetType" value="listing" /><input type="hidden" name="targetId" value={l.id} />
                <div><label className="label" htmlFor="reason">Reason</label>
                  <select id="reason" name="reason" className="input" required>{Object.entries(REPORT_REASONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                <div><label className="label" htmlFor="rnote">Details (optional)</label><textarea id="rnote" name="note" maxLength={1000} className="input !min-h-20" /></div>
                <SubmitButton className="btn btn-danger btn-sm">Send report</SubmitButton>
              </ActionForm>
            </details>
          )}
        </div>
      </div>

      {/* Reviews */}
      <section className="mt-20" aria-labelledby="reviews">
        <div className="rule-top pt-4"><h2 id="reviews" className="text-2xl">Reviews from completed orders</h2></div>
        {reviews.length ? (
          <ul className="mt-2 grid gap-x-10 md:grid-cols-2">
            {reviews.map((r: { id: string; rating: number; body: string | null; seller_reply: string | null; created_at: string; is_synthetic: boolean; display_name: string }) => (
              <li key={r.id} className="border-b border-line py-5">
                <p className="flex items-center gap-3 text-sm"><span aria-label={`${r.rating} out of 5`} className="font-bold text-navy">{'★'.repeat(r.rating)}<span className="text-line-strong">{'★'.repeat(5 - r.rating)}</span></span><span className="text-muted">{r.display_name} · {formatDateTime(r.created_at)}</span>{r.is_synthetic && <DemoTag />}</p>
                {r.body && <p className="mt-2">{r.body}</p>}
                {r.seller_reply && <p className="mt-3 border-l-2 border-navy pl-3 text-sm"><span className="font-semibold">Seller reply: </span>{r.seller_reply}</p>}
              </li>
            ))}
          </ul>
        ) : <p className="mt-4 text-muted">No reviews yet. Reviews can only be written after a completed order or booking.</p>}
      </section>

      {related.length > 0 && (
        <section className="mt-20" aria-labelledby="related">
          <div className="rule-top pt-4"><h2 id="related" className="text-2xl">More in {l.category_name}</h2></div>
          <div className="mt-6 grid grid-cols-2 gap-x-5 gap-y-10 md:grid-cols-4">{related.map((r) => <ListingTile key={r.id} l={r} />)}</div>
        </section>
      )}
    </div>
  );
}

function PayChoice({ options }: { options: [string, string][] }) {
  if (!options.length) return <p className="notice notice-warn">This seller has not set up a payment method yet.</p>;
  return (
    <fieldset>
      <legend className="label">How you’ll pay</legend>
      <div className="space-y-1.5 text-[0.9375rem]">
        {options.map(([v, l], i) => <label key={v} className="flex items-center gap-2"><input type="radio" name="paymentMethod" value={v} defaultChecked={i === 0} required className="check" />{l}</label>)}
      </div>
    </fieldset>
  );
}
