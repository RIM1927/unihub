import { formatDateTime } from '@/lib/time';
import { formatRM, senToDecimal } from '@/lib/money';
import { ActionForm, SubmitButton } from './forms';
import { StatusTag } from './ui';
import { MediaImage } from './media';
import { disputeAction, evidenceAction, refundRequestAction, reviewAction } from '@/actions/buyer';

interface Payment { id: string; method: string; status: string; amount_sen: number; refunded_sen: number }

/** Buyer-side payment actions: DuitNow instructions + reference, refund request. Never marks anything paid. */
export function BuyerPaymentPanel({ payment, evidence, refunds, qrMediaId }: { payment: Payment; evidence: { id: string; reference_text: string | null; media_id: string | null; created_at: string }[]; refunds: { id: string; amount_sen: number; status: string; reason: string; decision_note: string | null }[]; qrMediaId: string | null }) {
  return (
    <div className="space-y-5">
      {payment.status === 'pending' && payment.method === 'duitnow_qr_direct' && (
        <div className="panel panel-pad grid gap-5 md:grid-cols-[10rem_1fr]">
          {qrMediaId ? <MediaImage id={qrMediaId} alt="Seller’s DuitNow QR code" className="w-40 border border-line" /> : <p className="text-sm text-muted">The seller hasn’t uploaded a QR image.</p>}
          <div className="text-[0.9375rem]">
            <p className="font-semibold">Pay {formatRM(payment.amount_sen)} with your banking or e-wallet app</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>Scan the seller’s QR and pay the exact amount.</li>
              <li>Enter the transaction reference below (and a screenshot if you like).</li>
              <li>The seller checks their account and confirms. Your order shows “Payment confirmed” only then.</li>
            </ol>
            <p className="hint mt-2">UniHub isn’t connected to DuitNow or any bank: we can’t see the transfer ourselves.</p>
          </div>
        </div>
      )}
      {payment.status === 'pending' && payment.method === 'cash' && <p className="notice">Pay {formatRM(payment.amount_sen)} in cash when you collect. The seller confirms receipt in UniHub.</p>}
      {evidence.length > 0 && (
        <div><p className="label">Details you sent</p><ul className="space-y-1 text-sm">{evidence.map((e) => (
          <li key={e.id}>{formatDateTime(e.created_at)} — {e.reference_text ?? 'Screenshot'} {e.media_id && <a className="link" href={`/media/${e.media_id}`} target="_blank" rel="noopener">view</a>}</li>))}</ul></div>
      )}
      {payment.status === 'pending' && (
        <details className="panel panel-pad" open={payment.method === 'duitnow_qr_direct' && evidence.length === 0}>
          <summary className="cursor-pointer font-semibold">{evidence.length ? 'Send another reference' : 'I’ve paid — send the reference'}</summary>
          <ActionForm action={evidenceAction} className="mt-4 space-y-3" resetOnSuccess>
            <input type="hidden" name="paymentId" value={payment.id} />
            <div><label className="label" htmlFor={`ref-${payment.id}`}>Transaction reference</label><input id={`ref-${payment.id}`} name="reference" maxLength={140} className="input" placeholder="e.g. DuitNow ref 2026121112345" /></div>
            <div><label className="label" htmlFor={`proof-${payment.id}`}>Screenshot (optional)</label><input id={`proof-${payment.id}`} name="proof" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="block text-sm" />
              <p className="hint">JPG, PNG, WebP or PDF up to 8 MB. Only you, the seller and moderators can see it.</p></div>
            <SubmitButton className="btn btn-primary btn-sm">Send to seller</SubmitButton>
          </ActionForm>
        </details>
      )}
      {refunds.length > 0 && (
        <div><p className="label">Refund requests</p><ul className="space-y-1 text-sm">{refunds.map((r) => <li key={r.id} className="flex flex-wrap items-center gap-2">{formatRM(r.amount_sen)} <StatusTag status={r.status} /> {r.reason}{r.decision_note && <span className="text-muted">— {r.decision_note}</span>}</li>)}</ul></div>
      )}
      {payment.status === 'confirmed' && payment.refunded_sen < payment.amount_sen && (
        <details className="panel panel-pad"><summary className="cursor-pointer font-semibold">Ask the seller for a refund</summary>
          <ActionForm action={refundRequestAction} className="mt-4 space-y-3" resetOnSuccess>
            <input type="hidden" name="paymentId" value={payment.id} />
            <div><label className="label" htmlFor={`amt-${payment.id}`}>Amount (RM)</label><input id={`amt-${payment.id}`} name="amount" inputMode="decimal" required className="input w-40" placeholder={senToDecimal(payment.amount_sen - payment.refunded_sen)} />
              <p className="hint">Up to {formatRM(payment.amount_sen - payment.refunded_sen)}.</p></div>
            <div><label className="label" htmlFor={`why-${payment.id}`}>What went wrong?</label><textarea id={`why-${payment.id}`} name="reason" required minLength={5} className="input !min-h-20" /></div>
            <SubmitButton className="btn btn-secondary btn-sm">Request refund</SubmitButton>
          </ActionForm>
        </details>
      )}
    </div>
  );
}

export function ReviewForm({ field, id }: { field: 'orderId' | 'bookingId'; id: string }) {
  return (
    <ActionForm action={reviewAction} className="mt-3 space-y-3">
      <input type="hidden" name={field} value={id} />
      <fieldset><legend className="label">Rating</legend>
        <div className="flex gap-3">{[5, 4, 3, 2, 1].map((n) => <label key={n} className="flex items-center gap-1 text-[0.9375rem]"><input type="radio" name="rating" value={n} required className="check" />{n}★</label>)}</div></fieldset>
      <div><label className="label" htmlFor={`rv-${id}`}>Your review (optional)</label><textarea id={`rv-${id}`} name="body" maxLength={2000} className="input !min-h-24" /></div>
      <SubmitButton className="btn btn-primary btn-sm">Post review</SubmitButton>
    </ActionForm>
  );
}

export function DisputeForm({ field, id }: { field: 'orderId' | 'bookingId'; id: string }) {
  return (
    <details className="panel panel-pad"><summary className="cursor-pointer font-semibold">Report a problem (open a dispute)</summary>
      <ActionForm action={disputeAction} className="mt-3 space-y-3">
        <input type="hidden" name={field} value={id} />
        <p className="hint">Try messaging the seller first. A dispute asks a campus moderator to review the order, messages and payment record.</p>
        <label className="label" htmlFor={`dp-${id}`}>What happened?</label><textarea id={`dp-${id}`} name="reason" required minLength={10} className="input !min-h-24" />
        <SubmitButton className="btn btn-danger btn-sm">Open dispute</SubmitButton>
      </ActionForm>
    </details>
  );
}
