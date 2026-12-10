import Link from 'next/link';
import { ActionForm, ActionButton, SubmitButton } from '@/components/forms';
import { Price, StatusTag, KeyValue } from '@/components/ui';
import { formatDateTime } from '@/lib/time';
import { senToDecimal } from '@/lib/money';
import {
  confirmPaymentAction, decideRefundAction, disputeAction, notReceivedAction, recordRefundAction,
} from '@/actions/studio';

type Cat = { id: string; name: string };

/** Shared business details fields (create, storefront, settings). */
export function BusinessFields({ b, categories, compact = false }: { b?: Record<string, any>; categories: Cat[]; compact?: boolean }) {
  return (
    <div className="space-y-5">
      {!compact && (
        <>
          <div>
            <label className="label" htmlFor="name">Business name</label>
            <input id="name" name="name" className="input" required minLength={2} maxLength={80} defaultValue={b?.name ?? ''} />
          </div>
          <div>
            <label className="label" htmlFor="description">Description</label>
            <textarea id="description" name="description" className="input" maxLength={2000} defaultValue={b?.description ?? ''} aria-describedby="description-hint" />
            <p className="hint" id="description-hint">At least 20 characters. Say what you sell, when and where.</p>
          </div>
          <div>
            <label className="label" htmlFor="categoryId">Main category</label>
            <select id="categoryId" name="categoryId" className="input" defaultValue={b?.primary_category_id ?? ''}>
              <option value="">Choose…</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        </>
      )}
      {compact && (
        <>
          <input type="hidden" name="name" value={b?.name ?? ''} />
          <input type="hidden" name="description" value={b?.description ?? ''} />
          <input type="hidden" name="categoryId" value={b?.primary_category_id ?? ''} />
        </>
      )}
      <fieldset className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
        <legend className="label">Payment methods</legend>
        <label className="flex items-center gap-2"><input type="checkbox" className="check" name="acceptsCash" defaultChecked={b ? b.accepts_cash : true} /> Cash</label>
        <label className="flex items-center gap-2"><input type="checkbox" className="check" name="acceptsDuitnow" defaultChecked={b?.accepts_duitnow ?? false} /> DuitNow QR (your own QR, paid directly to you)</label>
      </fieldset>
      <fieldset className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
        <legend className="label">Fulfilment</legend>
        <label className="flex items-center gap-2"><input type="checkbox" className="check" name="offersPickup" defaultChecked={b ? b.offers_pickup : true} /> Campus pickup</label>
        <label className="flex items-center gap-2"><input type="checkbox" className="check" name="offersDelivery" defaultChecked={b?.offers_delivery ?? false} /> I deliver on campus</label>
        <div>
          <label className="label" htmlFor="deliveryFee">Delivery fee (RM)</label>
          <input id="deliveryFee" name="deliveryFee" className="input" inputMode="decimal" defaultValue={b ? senToDecimal(b.delivery_fee_sen) : '0.00'} aria-describedby="fee-hint" />
          <p className="hint" id="fee-hint">Maximum RM 10.00.</p>
        </div>
        <div>
          <label className="label" htmlFor="deliveryNote">Delivery note</label>
          <input id="deliveryNote" name="deliveryNote" className="input" maxLength={200} defaultValue={b?.delivery_note ?? ''} placeholder="e.g. Hostel blocks only, after 8 p.m." />
        </div>
      </fieldset>
      <fieldset className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
        <legend className="label">Contact and bookings</legend>
        <div>
          <label className="label" htmlFor="contactPreference">How buyers reach you</label>
          <select id="contactPreference" name="contactPreference" className="input" defaultValue={b?.contact_preference ?? 'in_app'}>
            <option value="in_app">UniHub messages only</option>
            <option value="in_app_and_phone">Messages, and show my phone to buyers with an order</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="contactPhone">Phone (optional)</label>
          <input id="contactPhone" name="contactPhone" className="input" inputMode="tel" maxLength={20} defaultValue={b?.contact_phone ?? ''} />
        </div>
        <div>
          <label className="label" htmlFor="cutoffMinutes">Free cancellation until (minutes before an appointment)</label>
          <input id="cutoffMinutes" name="cutoffMinutes" type="number" min={0} max={10080} className="input" defaultValue={b?.booking_cancel_cutoff_minutes ?? 180} />
        </div>
      </fieldset>
    </div>
  );
}

export function Timeline({ events }: { events: { to_status: string; from_status?: string | null; created_at: string | Date; display_name?: string | null; actor_role?: string; reason?: string | null; new_starts_at?: string | null }[] }) {
  if (!events.length) return <p className="text-muted">No history yet.</p>;
  return (
    <ol className="space-y-3 border-l-2 border-navy pl-4">
      {events.map((e, i) => (
        <li key={i}>
          <div className="flex flex-wrap items-center gap-2"><StatusTag status={e.to_status} />
            <span className="text-sm text-muted">{formatDateTime(e.created_at)} · {e.display_name ?? e.actor_role ?? 'system'}</span>
          </div>
          {e.new_starts_at && e.from_status === e.to_status && <p className="text-sm">Moved to {formatDateTime(e.new_starts_at)}</p>}
          {e.reason && <p className="mt-1 text-sm">{e.reason}</p>}
        </li>
      ))}
    </ol>
  );
}

const METHOD: Record<string, string> = { cash: 'Cash', duitnow_qr_direct: 'DuitNow QR (to your account)' };

/** Payment ledger block for a seller: evidence, confirm / not received, refunds, dispute. */
export function PaymentPanel({ block, source }: { block: NonNullable<Awaited<ReturnType<typeof import('@/server/studio-queries').paymentBlock>>>; source: { orderId?: string; bookingId?: string } }) {
  const { payment: p, evidence, events, refunds, refundRequests } = block;
  const refundable = p.amount_sen - p.refunded_sen;
  return (
    <section className="panel panel-pad space-y-5" aria-labelledby="pay-h">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="pay-h" className="text-xl">Payment</h2>
        <StatusTag status={p.status} />
      </div>
      <KeyValue items={[
        ['Method', METHOD[p.method] ?? p.method],
        ['Amount', <Price key="a" sen={p.amount_sen} />],
        ...(p.refunded_sen ? [['Refunded', <Price key="r" sen={p.refunded_sen} />] as [string, React.ReactNode]] : []),
        ...(p.receipt_no ? [['Receipt', p.receipt_no] as [string, React.ReactNode]] : []),
        ...(p.confirmed_at ? [['Confirmed', formatDateTime(p.confirmed_at)] as [string, React.ReactNode]] : []),
      ]} />
      <p className="notice text-sm">UniHub does not receive this money. Only mark it received once it is in your hand or your account. A screenshot is not proof of settlement — check your bank or e-wallet.</p>
      <div>
        <h3 className="eyebrow mb-2">Buyer’s payment details</h3>
        {evidence.length === 0 ? <p className="text-sm text-muted">None submitted.</p> : (
          <ul className="space-y-1 text-sm">
            {evidence.map((e) => (
              <li key={e.id}>{formatDateTime(e.created_at)} — {e.reference_text ?? 'No reference'}
                {e.media_id && <> · <a className="link" href={`/media/${e.media_id}`} target="_blank" rel="noopener">view {e.mime_type === 'application/pdf' ? 'PDF' : 'screenshot'}</a></>}
              </li>
            ))}
          </ul>
        )}
      </div>
      {p.status === 'pending' && (
        <div className="flex flex-wrap items-start gap-4">
          <ActionButton action={confirmPaymentAction} fields={{ paymentId: p.id }} label="I received this payment" />
          <ActionForm action={notReceivedAction} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="paymentId" value={p.id} />
            <div><label className="label" htmlFor="nr-note">Not received?</label><input id="nr-note" name="note" className="input" placeholder="What the buyer should check" required /></div>
            <SubmitButton className="btn btn-danger btn-sm">Mark not received</SubmitButton>
          </ActionForm>
        </div>
      )}
      {refundRequests.length > 0 && (
        <div>
          <h3 className="eyebrow mb-2">Refund requests</h3>
          <ul className="space-y-3">
            {refundRequests.map((r) => (
              <li key={r.id} className="border-t border-line pt-3">
                <p><Price sen={r.amount_sen} className="font-bold" /> — {r.reason} <StatusTag status={r.status} /></p>
                {r.status === 'requested' && (
                  <ActionForm action={decideRefundAction} className="mt-2 flex flex-wrap items-end gap-2">
                    <input type="hidden" name="requestId" value={r.id} />
                    <div><label className="label" htmlFor={`rn-${r.id}`}>Note to buyer</label><input id={`rn-${r.id}`} name="note" className="input" /></div>
                    <button name="decision" value="approve" className="btn btn-primary btn-sm">Approve and record refund</button>
                    <button name="decision" value="reject" className="btn btn-secondary btn-sm">Decline</button>
                  </ActionForm>
                )}
                {r.decision_note && <p className="text-sm text-muted">Note: {r.decision_note}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {['confirmed', 'disputed'].includes(p.status) && refundable > 0 && (
        <details className="border-t border-line pt-3">
          <summary className="cursor-pointer font-semibold text-navy">Record a refund you have given</summary>
          <ActionForm action={recordRefundAction} className="mt-3 grid gap-3 sm:grid-cols-[10rem_1fr_auto] sm:items-end">
            <input type="hidden" name="paymentId" value={p.id} />
            <div><label className="label" htmlFor="ref-amt">Amount (RM)</label><input id="ref-amt" name="amount" className="input" inputMode="decimal" placeholder={senToDecimal(refundable)} required /></div>
            <div><label className="label" htmlFor="ref-why">Reason</label><input id="ref-why" name="reason" className="input" required /></div>
            <SubmitButton className="btn btn-secondary">Record refund</SubmitButton>
          </ActionForm>
        </details>
      )}
      {refunds.length > 0 && (
        <p className="text-sm text-muted">Refunds: {refunds.map((r, i) => <span key={i}>{formatDateTime(r.created_at)} <Price sen={r.amount_sen} /> ({r.reason}); </span>)}</p>
      )}
      {events.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm font-semibold text-navy">Payment audit trail</summary>
          <ul className="mt-2 space-y-1 text-sm">
            {events.map((e, i) => <li key={i}>{formatDateTime(e.created_at)} — {e.from_status ?? 'new'} → {e.to_status}{e.amount_sen ? ` (${senToDecimal(e.amount_sen)})` : ''}{e.note ? ` · ${e.note}` : ''}{e.display_name ? ` · ${e.display_name}` : ''}</li>)}
          </ul>
        </details>
      )}
      <details className="border-t border-line pt-3">
        <summary className="cursor-pointer text-sm font-semibold text-navy">Open a dispute</summary>
        <ActionForm action={disputeAction} className="mt-3 space-y-3">
          {source.orderId && <input type="hidden" name="orderId" value={source.orderId} />}
          {source.bookingId && <input type="hidden" name="bookingId" value={source.bookingId} />}
          <div><label className="label" htmlFor="dp-r">What went wrong?</label><textarea id="dp-r" name="reason" className="input" minLength={10} required /></div>
          <SubmitButton className="btn btn-danger btn-sm">Open dispute</SubmitButton>
        </ActionForm>
      </details>
    </section>
  );
}

export function NoBusiness() {
  return <p className="notice">You don’t have a business yet. <Link className="link" href="/studio">Set one up</Link>.</p>;
}
