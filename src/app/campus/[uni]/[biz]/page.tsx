import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { storefront, searchListings } from '@/server/catalog';
import { getActor } from '@/lib/session';
import { q } from '@/lib/db';
import { WEEKDAYS, formatDateTime } from '@/lib/time';
import { ListingTile } from '@/components/listing-card';
import { DemoTag, VerifiedBadges } from '@/components/ui';
import { MediaImage } from '@/components/media';
import { ActionButton, ActionForm, SubmitButton } from '@/components/forms';
import { reportAction, saveBusinessAction, startConversation } from '@/actions/buyer';
import { REPORT_REASONS } from '@/server/reports';

type P = { uni: string; biz: string };
export async function generateMetadata({ params }: { params: Promise<P> }): Promise<Metadata> {
  const p = await params; const s = await storefront(p.uni, p.biz);
  return { title: s?.business.name ?? 'Seller', description: s?.business.description?.slice(0, 150) };
}

export default async function Storefront({ params }: { params: Promise<P> }) {
  const p = await params;
  const s = await storefront(p.uni, p.biz);
  if (!s) notFound();
  const { business: b, hours, pickupPoints, reviews } = s;
  const actor = await getActor();
  const isMember = !!actor?.businesses.some((x) => x.id === b.id);
  if (b.status !== 'approved' && !isMember) notFound();
  const listings = await searchListings({ universityId: b.university_id, businessId: b.id, pageSize: 60, sort: 'newest' });
  const saved = actor ? !!(await q(`select 1 from app.saved_businesses where user_id=$1 and business_id=$2`, [actor.id, b.id])).rowCount : false;
  const ownerVerified = (await q(`select exists (select 1 from app.university_memberships where user_id=$1 and university_id=$2 and status='approved') v`, [b.owner_id, b.university_id])).rows[0].v;
  const groups = [['product', 'Products'], ['service_appointment', 'Book an appointment'], ['service_request', 'Request a quote']] as const;

  return (
    <div>
      <section className="border-b border-line">
        <div className="wrap grid gap-8 py-10 lg:grid-cols-[1.5fr_1fr] lg:items-end">
          <div>
            <p className="eyebrow"><Link href={`/campus/${b.university_slug}`} className="hover:underline">{b.university_name}</Link>{b.category_name ? ` · ${b.category_name}` : ''}</p>
            <div className="mt-3 flex items-center gap-4">
              {b.logo_media_id && <MediaImage id={b.logo_media_id} alt="" className="h-16 w-16 border border-line object-cover" />}
              <h1 className="display-l">{b.name}</h1>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2"><VerifiedBadges verifiedStudent={ownerVerified} verifiedBusiness={b.verified_business} />{b.is_synthetic && <DemoTag />}</div>
            <p className="lede mt-5">{b.description}</p>
            {b.is_synthetic && <p className="notice notice-warn mt-5">Synthetic demonstration business for development and testing — not a real seller.</p>}
            {b.status !== 'approved' && <p className="notice mt-5">Preview — status: {b.status}. Buyers can’t see this storefront yet.</p>}
          </div>
          <div className="grid gap-4">
            {b.cover_media_id && <MediaImage id={b.cover_media_id} alt={`${b.name} cover`} className="aspect-[16/10] w-full object-cover" />}
            <dl className="grid grid-cols-3 border-t-2 border-navy pt-3 text-center">
              <div><dt className="eyebrow">Rating</dt><dd className="font-display text-2xl text-navy tabular">{b.rating_avg ?? '—'}</dd><dd className="text-xs text-muted">{b.rating_count} reviews</dd></div>
              <div><dt className="eyebrow">Completed</dt><dd className="font-display text-2xl text-navy tabular">{b.completed_count}</dd><dd className="text-xs text-muted">orders &amp; bookings</dd></div>
              <div><dt className="eyebrow">On UniHub</dt><dd className="font-display text-2xl text-navy tabular">{b.approved_at ? new Date(b.approved_at).getFullYear() : '—'}</dd><dd className="text-xs text-muted">since</dd></div>
            </dl>
            {actor && !isMember && (
              <div className="flex flex-wrap gap-2">
                <form action={startConversation}><input type="hidden" name="businessId" value={b.id} /><button className="btn btn-primary btn-sm">Message</button></form>
                <ActionButton action={saveBusinessAction} fields={{ businessId: b.id }} label={saved ? 'Saved' : 'Save business'} className="btn btn-secondary btn-sm" />
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="wrap mt-12 grid gap-12 lg:grid-cols-[1fr_17rem]">
        <div className="space-y-16">
          {groups.map(([type, label]) => {
            const items = listings.items.filter((x) => x.type === type);
            if (!items.length) return null;
            return (
              <section key={type} aria-labelledby={`g-${type}`}>
                <div className="rule-top pt-4"><h2 id={`g-${type}`} className="text-2xl">{label}</h2></div>
                <div className="mt-6 grid grid-cols-2 gap-x-5 gap-y-10 md:grid-cols-3">{items.map((l) => <ListingTile key={l.id} l={l} />)}</div>
              </section>
            );
          })}
          {!listings.items.length && <p className="text-muted">No active listings right now.</p>}
          <section aria-labelledby="rv">
            <div className="rule-top pt-4"><h2 id="rv" className="text-2xl">Reviews</h2></div>
            {reviews.length ? (
              <ul>{reviews.map((r: { rating: number; body: string | null; seller_reply: string | null; created_at: string; is_synthetic: boolean; display_name: string; listing_title: string | null }, i: number) => (
                <li key={i} className="border-b border-line py-4">
                  <p className="flex flex-wrap items-center gap-3 text-sm"><span className="font-bold text-navy">{'★'.repeat(r.rating)}</span><span className="text-muted">{r.display_name}{r.listing_title ? ` · ${r.listing_title}` : ''} · {formatDateTime(r.created_at)}</span>{r.is_synthetic && <DemoTag />}</p>
                  {r.body && <p className="mt-1.5">{r.body}</p>}
                  {r.seller_reply && <p className="mt-2 border-l-2 border-navy pl-3 text-sm"><span className="font-semibold">Reply: </span>{r.seller_reply}</p>}
                </li>))}
              </ul>
            ) : <p className="mt-4 text-muted">No reviews yet.</p>}
          </section>
        </div>
        <aside className="space-y-8 text-[0.9375rem]">
          {hours.length > 0 && (
            <div><p className="eyebrow">Hours (Malaysia time)</p>
              <table className="mt-2 w-full"><tbody>{hours.map((h: { weekday: number; s: string; e: string }, i: number) => (
                <tr key={i} className="border-b border-line"><th scope="row" className="py-1.5 text-left font-normal text-muted">{WEEKDAYS[h.weekday].slice(0, 3)}</th><td className="py-1.5 text-right tabular">{h.s}–{h.e}</td></tr>))}</tbody></table>
            </div>
          )}
          <div><p className="eyebrow">Pickup</p><ul className="mt-2 space-y-1">{pickupPoints.map((x: { label: string }) => <li key={x.label}>{x.label}</li>)}</ul>
            {b.offers_delivery && <p className="mt-2 text-muted">Also delivers on campus.</p>}</div>
          <div><p className="eyebrow">Payment</p><p className="mt-2">{[b.accepts_cash && 'Cash', b.accepts_duitnow && b.duitnow_qr_media_id && 'DuitNow QR'].filter(Boolean).join(' · ')}</p></div>
          {actor && !isMember && (
            <details><summary className="cursor-pointer text-sm text-muted underline underline-offset-4">Report this business</summary>
              <ActionForm action={reportAction} className="mt-3 space-y-3" resetOnSuccess>
                <input type="hidden" name="targetType" value="business" /><input type="hidden" name="targetId" value={b.id} />
                <select name="reason" className="input" aria-label="Reason" required>{Object.entries(REPORT_REASONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                <textarea name="note" className="input !min-h-20" aria-label="Details" maxLength={1000} />
                <SubmitButton className="btn btn-danger btn-sm">Send report</SubmitButton>
              </ActionForm>
            </details>
          )}
        </aside>
      </div>
    </div>
  );
}
