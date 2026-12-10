import { formatDateTime } from '@/lib/time';
import { formatRM } from '@/lib/money';
import { StatusTag } from './ui';

export interface TimelineEvent { to_status: string; from_status: string | null; actor_role: string; reason: string | null; created_at: string; new_starts_at?: string | null }

export function Timeline({ events }: { events: TimelineEvent[] }) {
  return (
    <ol className="relative ml-2 border-l-2 border-line">
      {events.map((e, i) => (
        <li key={i} className="relative pb-5 pl-5 last:pb-0">
          <span className={`absolute -left-[7px] top-1.5 h-3 w-3 border-2 ${i === events.length - 1 ? 'border-navy bg-navy' : 'border-line-strong bg-ivory'}`} aria-hidden="true" />
          <p className="font-semibold capitalize">{e.from_status === e.to_status && e.new_starts_at ? 'Rescheduled' : e.to_status.replace(/_/g, ' ')}</p>
          <p className="text-sm text-muted">{formatDateTime(e.created_at)} · by {e.actor_role}{e.new_starts_at && e.from_status === e.to_status ? ` · new time ${formatDateTime(e.new_starts_at)}` : ''}</p>
          {e.reason && <p className="mt-1 text-sm">{e.reason}</p>}
        </li>
      ))}
    </ol>
  );
}

export interface PaymentRow { id: string; method: string; status: string; amount_sen: number; refunded_sen: number; receipt_no: string | null; confirmed_at: string | null }
export function PaymentSummary({ p }: { p: PaymentRow }) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
      <StatusTag status={p.status} label={`Payment ${p.status}`} />
      <span>{p.method === 'cash' ? 'Cash' : 'DuitNow QR (to seller)'}</span>
      <span className="font-semibold tabular">{formatRM(p.amount_sen)}</span>
      {p.refunded_sen > 0 && <span className="text-sm">Refunded {formatRM(p.refunded_sen)}</span>}
      {p.receipt_no && <span className="text-sm text-muted">Receipt {p.receipt_no} · {p.confirmed_at && formatDateTime(p.confirmed_at)}</span>}
    </div>
  );
}
