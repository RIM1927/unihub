import Link from 'next/link';
import { KeyValue, Price, StatusTag } from '@/components/ui';
import { Timeline, when } from './kit';

type Detail = {
  payment: Record<string, any>;
  evidence: Record<string, any>[];
  events: Record<string, any>[];
  refunds: Record<string, any>[];
  refundRequests: Record<string, any>[];
};

export function PaymentPanel({ d, linkSelf = true }: { d: Detail; linkSelf?: boolean }) {
  const p = d.payment;
  return (
    <section className="panel panel-pad space-y-5" aria-labelledby={`pay-${p.id}`}>
      <div className="flex items-center justify-between gap-3">
        <h2 id={`pay-${p.id}`} className="text-xl">Payment</h2>
        {linkSelf && <Link className="link text-sm" href={`/admin/payments/${p.id}`}>Open payment</Link>}
      </div>
      <KeyValue items={[
        ['Status', <StatusTag key="s" status={p.status} />],
        ['Method', p.method === 'cash' ? 'Cash' : 'DuitNow QR (direct to seller)'],
        ['Amount', <Price key="a" sen={p.amount_sen} />],
        ['Refunded', <Price key="r" sen={p.refunded_sen} />],
        ['Receipt', p.receipt_no ?? '—'],
        ['Confirmed', p.confirmed_at ? `${when(p.confirmed_at)} by ${p.confirmed_by_email ?? 'unknown'}` : 'Not confirmed'],
      ]} />
      <div>
        <h3 className="mb-2 text-base">Evidence from buyer</h3>
        <p className="hint mb-2">Evidence is information only. It never confirms a payment by itself.</p>
        {d.evidence.length === 0 ? <p className="text-muted">None submitted.</p> : (
          <ul className="space-y-2 text-sm">
            {d.evidence.map((e, i) => (
              <li key={i} className="border-l-2 border-line pl-3">
                <span className="font-semibold">{e.reference_text ?? 'No reference'}</span> · {when(e.created_at)} · {e.email}
                {e.media_id && <> · <a className="link" href={`/media/${e.media_id}`} target="_blank" rel="noopener">View file</a> <span className="text-muted">(opens securely; access is logged)</span></>}
              </li>
            ))}
          </ul>
        )}
      </div>
      {(d.refunds.length > 0 || d.refundRequests.length > 0) && (
        <div>
          <h3 className="mb-2 text-base">Refunds</h3>
          <ul className="space-y-1 text-sm">
            {d.refundRequests.map((r, i) => <li key={`q${i}`}>Requested <Price sen={r.amount_sen} /> — {r.reason} · <StatusTag status={r.status} /></li>)}
            {d.refunds.map((r, i) => <li key={`r${i}`}>Recorded <Price sen={r.amount_sen} /> — {r.reason} · {when(r.created_at)} · {r.email}</li>)}
          </ul>
        </div>
      )}
      <div>
        <h3 className="mb-2 text-base">Payment history</h3>
        <Timeline items={d.events.map((e) => ({ at: e.created_at, title: `${e.from_status ?? 'new'} → ${e.to_status}`, detail: e.note, who: e.email }))} />
      </div>
    </section>
  );
}
