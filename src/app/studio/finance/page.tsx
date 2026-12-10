import { studio } from '@/components/studio/context';
import { read } from '@/lib/db';
import { commissionRecords, settlementsOf } from '@/server/studio-queries';
import { outstandingFor } from '@/server/commission';
import { EmptyState, PageHeader, Price, Stat, StatusTag } from '@/components/ui';
import { ActionForm, SubmitButton } from '@/components/forms';
import { NoBusiness } from '@/components/studio/parts';
import { bpsToPercent, senToDecimal } from '@/lib/money';
import { formatDate, formatDateTime } from '@/lib/time';
import { settlementAction } from '@/actions/studio';

export const metadata = { title: 'Earnings & commission' };

export default async function FinancePage() {
  const { actor, biz } = await studio('/studio/finance');
  if (!biz) return <NoBusiness />;
  const [bal, recs, sts] = await read({ userId: actor.id }, async (db) => [await outstandingFor(db, biz.id), await commissionRecords(db, biz.id), await settlementsOf(db, biz.id)] as const);
  const pending = sts.filter((s) => s.status === 'submitted').reduce((a, s) => a + s.amount_sen, 0);
  const canSettle = bal.outstanding_sen - pending;
  const anySynthetic = recs.some((r) => r.is_synthetic_policy);

  return (
    <div className="space-y-10">
      <PageHeader eyebrow="Money" title="Earnings & commission"
        actions={<a className="btn btn-secondary btn-sm" href={`/studio/export?b=${biz.id}&kind=commission`}>Export commission CSV</a>}>
        UniHub does not hold your money; commission is owed by you and settled here.
      </PageHeader>

      <div className="notice text-sm">
        Buyers pay you directly in cash or by DuitNow QR to your own account. When an order or appointment is <strong>completed and its payment confirmed</strong>, UniHub records the commission you owe at the rate that applied when it was placed. Refunds reduce it automatically. Pay the outstanding balance to UniHub and submit your payment reference below; an administrator confirms it.
      </div>
      {anySynthetic && <p className="notice notice-warn">Some records use a <strong>development test rate</strong>. The commercial commission rate has not been set yet; these figures are for testing only.</p>}

      <section className="grid grid-cols-2 gap-6 md:grid-cols-4" aria-label="Balance">
        <Stat label="Commission recorded" value={<Price sen={bal.commission_sen} />} />
        <Stat label="Adjustments (refunds)" value={<Price sen={bal.adjustments_sen} />} />
        <Stat label="Settled" value={<Price sen={bal.settled_sen} />} />
        <Stat label="Outstanding" value={<Price sen={bal.outstanding_sen} />} hint={pending ? `${senToDecimal(pending)} awaiting review` : undefined} />
      </section>

      <section className="panel panel-pad" aria-labelledby="pay">
        <h2 id="pay" className="mb-1 text-xl">Settle commission</h2>
        {canSettle <= 0 ? <p className="text-sm text-muted">Nothing to settle right now.</p> : (
          <>
            <p className="mb-4 text-sm text-muted">Pay UniHub, then record it here. You can settle up to <Price sen={canSettle} className="font-semibold text-ink" />.</p>
            <ActionForm action={settlementAction} className="grid gap-4 sm:grid-cols-2" resetOnSuccess>
              <input type="hidden" name="businessId" value={biz.id} />
              <div><label className="label" htmlFor="amount">Amount paid (RM)</label><input id="amount" name="amount" className="input" inputMode="decimal" required defaultValue={senToDecimal(canSettle)} /></div>
              <div><label className="label" htmlFor="reference">Payment reference</label><input id="reference" name="reference" className="input" required minLength={3} maxLength={140} placeholder="Bank or DuitNow transaction reference" /></div>
              <div className="sm:col-span-2"><label className="label" htmlFor="evidence">Receipt (optional, image or PDF)</label><input id="evidence" type="file" name="evidence" accept="image/jpeg,image/png,image/webp,application/pdf" className="block text-sm" /></div>
              <div><SubmitButton>Submit settlement</SubmitButton></div>
            </ActionForm>
          </>
        )}
      </section>

      <section aria-labelledby="hist">
        <h2 id="hist" className="mb-3 text-xl">Settlement history</h2>
        {sts.length === 0 ? <p className="text-muted">No settlements yet.</p> : (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Reference</th><th>Submitted</th><th>Your payment ref</th><th>Status</th><th className="text-right">Amount</th></tr></thead>
            <tbody>{sts.map((s) => (
              <tr key={s.id}><td className="font-semibold">{s.public_ref}</td><td>{formatDateTime(s.created_at)}</td><td>{s.reference_text}{s.evidence_media_id && <> · <a className="link" href={`/media/${s.evidence_media_id}`} target="_blank" rel="noopener">receipt</a></>}</td>
                <td><StatusTag status={s.status} />{s.review_note && <span className="block text-sm text-muted">{s.review_note}</span>}</td><td className="text-right"><Price sen={s.amount_sen} /></td></tr>
            ))}</tbody>
          </table></div>
        )}
      </section>

      <section aria-labelledby="recs">
        <h2 id="recs" className="mb-3 text-xl">Commission records</h2>
        {recs.length === 0 ? <EmptyState title="No commission yet">Records appear when a completed transaction’s payment is confirmed.</EmptyState> : (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Date</th><th>Transaction</th><th className="text-right">Eligible</th><th>Rate</th><th className="text-right">Commission</th><th className="text-right">Adjust.</th><th className="text-right">Settled</th><th className="text-right">Your net</th></tr></thead>
            <tbody>{recs.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap">{formatDate(r.created_at)}</td>
                <td>{r.order_ref ?? r.booking_ref}<span className="block text-sm text-muted">{r.order_ref ? 'Order' : 'Appointment'}</span></td>
                <td className="text-right"><Price sen={r.eligible_sen} />{r.refunded_sen > 0 && <span className="block text-sm text-muted">after {senToDecimal(r.refunded_sen)} refund</span>}</td>
                <td>{bpsToPercent(r.rate_bps)}{r.is_synthetic_policy && <span className="tag tag-demo ml-1">Development test rate</span>}</td>
                <td className="text-right"><Price sen={r.commission_sen} /></td>
                <td className="text-right">{r.adjustments_sen ? <Price sen={r.adjustments_sen} /> : '—'}</td>
                <td className="text-right">{r.settled_sen ? <Price sen={r.settled_sen} /> : '—'}</td>
                <td className="text-right"><Price sen={r.seller_net_sen} /></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
    </div>
  );
}
