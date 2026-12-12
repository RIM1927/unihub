import Link from 'next/link';
import { studio } from '@/components/studio/context';
import { read } from '@/lib/db';
import { needsAttention, categoriesFor } from '@/server/studio-queries';
import { onboardingChecklist } from '@/server/businesses';
import { sellerAnalytics } from '@/server/analytics';
import { addDays, formatDateTime, formatTime, localDateOf } from '@/lib/time';
import { PageHeader, Price, Stat, StatusTag, EmptyState } from '@/components/ui';
import { ActionForm, ActionButton, SubmitButton } from '@/components/forms';
import { BusinessFields } from '@/components/studio/parts';
import { createBusinessAction, selectBusiness, submitBusinessAction } from '@/actions/studio';

export default async function StudioHome({ searchParams }: { searchParams: Promise<{ b?: string }> }) {
  const { b } = await searchParams;
  const { actor, biz } = await studio('/studio', b);

  if (!biz) {
    const approved = actor.memberships.filter((m) => m.status === 'approved');
    const categories = approved.length ? await read({ userId: actor.id }, (db) => categoriesFor(db)) : [];
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader eyebrow="Business Studio" title="Start selling on your campus">
          Set up your business once. You keep one account for buying and selling.
        </PageHeader>
        <ol className="mb-8 grid gap-4 sm:grid-cols-3">
          {['Verified student affiliation with your university', 'Business details, pickup points and payment methods', 'Your first listing, then submit for moderator review'].map((t, i) => (
            <li key={t} className="border-t-2 border-navy pt-3"><span className="font-display text-2xl text-navy">0{i + 1}</span><p className="mt-1 text-sm">{t}</p></li>
          ))}
        </ol>
        {!actor.emailVerified ? (
          <p className="notice notice-warn">Confirm your email address first. Check your inbox or <Link className="link" href="/account/verification">resend the link</Link>.</p>
        ) : approved.length === 0 ? (
          <div className="notice notice-warn">
            <p className="font-semibold">You need a verified student affiliation to sell.</p>
            <p className="mt-1">Selling is restricted to students of the university whose campus you sell on. <Link className="link" href="/account/verification">Verify your affiliation</Link>.</p>
          </div>
        ) : (
          <section className="panel panel-pad">
            <h2 className="mb-5 text-2xl">Create your business</h2>
            <ActionForm action={createBusinessAction}>
              <div>
                <label className="label" htmlFor="universityId">University</label>
                <select id="universityId" name="universityId" className="input" required>
                  {approved.map((m) => <option key={m.universityId} value={m.universityId}>{m.universityName}</option>)}
                </select>
                <p className="hint">Your storefront is visible to students browsing this university.</p>
              </div>
              <BusinessFields categories={categories} />
              <SubmitButton>Create business</SubmitButton>
            </ActionForm>
          </section>
        )}
      </div>
    );
  }

  const today = localDateOf(new Date());
  const [att, check, stats] = await read({ userId: actor.id }, async (db) => [
    await needsAttention(db, biz.id),
    await onboardingChecklist(db, biz.id),
    await sellerAnalytics(db, biz.id, { from: addDays(today, -29), to: today }),
  ] as const);
  const attentionCount = att.orders.length + att.bookingsPending.length + att.payments.length + att.refunds.length + att.requests.length;

  return (
    <div>
      <PageHeader eyebrow={`${biz.short_name} · Business Studio`} title={biz.name}
        actions={<>
          <Link className="btn btn-secondary btn-sm" href={`/campus/${biz.university_slug}/${biz.slug}`}>View storefront</Link>
          <Link className="btn btn-primary btn-sm" href="/studio/listings/new">New listing</Link>
        </>}>
        <span className="inline-flex items-center gap-2"><StatusTag status={biz.status} />{biz.verified_business && <span className="tag tag-solid">✓ Verified business</span>}{biz.is_synthetic && <span className="tag tag-demo">Demo data</span>}</span>
      </PageHeader>

      {actor.businesses.length > 1 && (
        <form action={selectBusiness} className="mb-6 flex flex-wrap items-end gap-2">
          <div><label className="label" htmlFor="sw">Switch business</label>
            <select id="sw" name="businessId" className="input" defaultValue={biz.id}>{actor.businesses.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
          <button className="btn btn-secondary">Switch</button>
        </form>
      )}

      {biz.status === 'submitted' && <p className="notice mb-6">Submitted for review. A moderator for {biz.short_name} will approve your business; listings go live after approval.</p>}
      {biz.status === 'rejected' && <p className="notice notice-danger mb-6"><strong>Not approved:</strong> {biz.status_reason}. Update your details and submit again.</p>}
      {biz.status === 'suspended' && <p className="notice notice-danger mb-6"><strong>Suspended:</strong> {biz.status_reason}. Your listings are paused. Contact support if you think this is a mistake.</p>}

      {(biz.status === 'draft' || biz.status === 'rejected') && (
        <section className="panel panel-pad mb-8" aria-labelledby="ck">
          <h2 id="ck" className="text-xl">Get ready for review</h2>
          <ul className="mt-4 space-y-2">
            {check.items.map((i) => (
              <li key={i.key} className="flex items-center gap-3">
                <span className={`tag ${i.done ? 'tag-ok' : 'tag-warn'}`}>{i.done ? '✓ Done' : '◷ To do'}</span>{i.label}
              </li>
            ))}
          </ul>
          <div className="mt-5">
            {check.ready ? <ActionButton action={submitBusinessAction} fields={{ businessId: biz.id }} label="Submit for review" className="btn btn-primary" />
              : <p className="text-sm text-muted">Finish the items above to submit. <Link className="link" href="/studio/profile">Storefront</Link> · <Link className="link" href="/studio/listings/new">New listing</Link> · <Link className="link" href="/studio/availability">Availability</Link></p>}
          </div>
        </section>
      )}

      <section aria-labelledby="att" className="mb-10">
        <h2 id="att" className="mb-4 text-2xl">Needs attention {attentionCount > 0 && <span className="text-muted">({attentionCount})</span>}</h2>
        {attentionCount === 0 && att.today.length === 0 ? <EmptyState title="Nothing waiting on you">New orders, booking requests and payments to confirm appear here.</EmptyState> : (
          <div className="grid gap-6 md:grid-cols-2">
            <AttList title="Orders to accept" empty="No new orders." rows={att.orders.map((o) => ({ href: `/studio/orders/${o.id}`, main: o.public_ref, side: <Price sen={o.total_sen} />, sub: `Accept by ${formatDateTime(o.accept_by)}` }))} />
            <AttList title="Booking requests" empty="No requests to approve." rows={att.bookingsPending.map((k) => ({ href: `/studio/bookings/${k.id}`, main: k.title, side: k.public_ref, sub: formatDateTime(k.starts_at) }))} />
            <AttList title="Today’s appointments" empty="Nothing booked today." rows={att.today.map((k) => ({ href: `/studio/bookings/${k.id}`, main: `${formatTime(k.starts_at)} · ${k.title}`, side: k.display_name, sub: k.public_ref }))} />
            <AttList title="Payments to confirm" empty="No payments waiting." rows={att.payments.map((p) => ({ href: p.order_id ? `/studio/orders/${p.order_id}` : `/studio/bookings/${p.booking_id}`, main: p.ref, side: <Price sen={p.amount_sen} />, sub: `${p.method === 'cash' ? 'Cash' : 'DuitNow QR'}${p.evidence ? ' · buyer sent details' : ''}` }))} />
            <AttList title="Quote requests" empty="No open requests." rows={att.requests.map((r) => ({ href: `/studio/requests/${r.id}`, main: r.title, side: r.public_ref, sub: formatDateTime(r.created_at) }))} />
            <AttList title="Refund requests" empty="No refund requests." rows={att.refunds.map((r) => ({ href: r.order_id ? `/studio/orders/${r.order_id}` : `/studio/bookings/${r.booking_id}`, main: r.reason, side: <Price sen={r.amount_sen} />, sub: 'Waiting for your decision' }))} />
          </div>
        )}
      </section>

      <section aria-labelledby="st">
        <div className="mb-4 flex items-end justify-between"><h2 id="st" className="text-2xl">Last 30 days</h2><Link className="link text-sm" href="/studio/analytics">Full analytics</Link></div>
        <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
          <Stat label="Gross sales" value={<Price sen={stats.gross_sen} />} />
          <Stat label="Net after refunds & commission" value={<Price sen={stats.net_sen} />} />
          <Stat label="Completed" value={stats.orders_completed + stats.bookings_completed} hint={`${stats.orders_completed} orders · ${stats.bookings_completed} bookings`} />
          <Stat label="Average order" value={<Price sen={stats.average_order_value_sen} />} />
        </div>
      </section>
    </div>
  );
}

function AttList({ title, rows, empty }: { title: string; empty: string; rows: { href: string; main: React.ReactNode; side: React.ReactNode; sub: string }[] }) {
  return (
    <div className="border-t-2 border-navy pt-3">
      <h3 className="eyebrow mb-2">{title} {rows.length > 0 && `· ${rows.length}`}</h3>
      {rows.length === 0 ? <p className="text-sm text-muted">{empty}</p> : (
        <ul className="divide-y divide-line">
          {rows.slice(0, 6).map((r, i) => (
            <li key={i}><Link href={r.href} className="flex items-start justify-between gap-3 py-2 hover:bg-white">
              <span><span className="font-semibold">{r.main}</span><span className="block text-sm text-muted">{r.sub}</span></span>
              <span className="shrink-0 text-sm font-semibold">{r.side}</span>
            </Link></li>
          ))}
        </ul>
      )}
    </div>
  );
}
