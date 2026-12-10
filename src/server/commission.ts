import 'server-only';
import type { Db } from '@/lib/db';
import { commissionSen } from '@/lib/money';
import { conflict, invalid, notFound } from '@/lib/errors';
import type { Actor } from './actor';
import { assertBusinessMember, assertCan, scopeFor } from './actor';
import { audit } from './audit';
import { notifyBusiness } from './notify';
import { publicRef } from '@/lib/crypto';

/**
 * Synthetic (development-only) policies are ignored in production unless explicitly allowed, so a
 * test rate can never silently become a commercial one.
 */
export const allowSyntheticPolicies = () =>
  process.env.NODE_ENV !== 'production' || process.env.ALLOW_SYNTHETIC_COMMISSION === '1';

/** Most specific active policy for a university/category at `at`. Null = no commission applies. */
export async function activePolicy(db: Db, universityId: string, categoryId: string | null, at: Date = new Date()) {
  const r = await db.query(
    `select id, rate_bps, is_synthetic from app.commission_policies
      where effective_from <= $3 and (effective_to is null or effective_to > $3)
        and (university_id is null or university_id = $1)
        and (category_id is null or category_id = $2)
        and (not is_synthetic or $4)
      order by (university_id is not null)::int + (category_id is not null)::int desc, effective_from desc
      limit 1`,
    [universityId, categoryId, at, allowSyntheticPolicies()]);
  return (r.rows[0] as { id: string; rate_bps: number; is_synthetic: boolean } | undefined) ?? null;
}

type Source = { orderId: string } | { bookingId: string };

/**
 * Create the commission record for a transaction once it is completed AND its payment is confirmed.
 * Idempotent: unique(order_id)/unique(booking_id) plus an existence check. Uses the policy snapshot
 * taken when the order/booking was placed, so later policy changes never alter history.
 * Commission base = goods/services value (subtotal − discount − refunds); seller delivery fees excluded.
 */
export async function evaluateCommission(db: Db, source: Source): Promise<'created' | 'exists' | 'not_eligible' | 'no_policy'> {
  const isOrder = 'orderId' in source;
  const id = isOrder ? source.orderId : source.bookingId;
  const existing = await db.query(`select 1 from app.commission_records where ${isOrder ? 'order_id' : 'booking_id'} = $1`, [id]);
  if (existing.rowCount) return 'exists';

  const t = isOrder
    ? await db.query(`select o.id, o.university_id, o.business_id, o.status, o.subtotal_sen as gross, o.discount_sen as discount,
                             o.commission_policy_id, o.commission_rate_bps, p.status as pay_status, p.refunded_sen, pol.is_synthetic
                        from app.orders o join app.payments p on p.order_id = o.id
                        left join app.commission_policies pol on pol.id = o.commission_policy_id
                       where o.id = $1`, [id])
    : await db.query(`select b.id, b.university_id, b.business_id, b.status, b.price_sen as gross, 0::bigint as discount,
                             b.commission_policy_id, b.commission_rate_bps, p.status as pay_status, p.refunded_sen, pol.is_synthetic
                        from app.bookings b join app.payments p on p.booking_id = b.id
                        left join app.commission_policies pol on pol.id = b.commission_policy_id
                       where b.id = $1`, [id]);
  if (!t.rowCount) throw notFound();
  const row = t.rows[0];
  if (row.status !== 'completed' || row.pay_status !== 'confirmed') return 'not_eligible';
  if (!row.commission_policy_id) return 'no_policy';

  const base = row.gross - row.discount;
  const refunded = Math.min(row.refunded_sen, base);
  const eligible = base - refunded;
  const commission = commissionSen(eligible, row.commission_rate_bps);
  await db.query(
    `insert into app.commission_records (university_id, business_id, order_id, booking_id, policy_id, gross_sen, discount_sen, refunded_sen,
        eligible_sen, rate_bps, commission_sen, seller_net_sen, is_synthetic_policy)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) on conflict do nothing`,
    [row.university_id, row.business_id, isOrder ? id : null, isOrder ? null : id, row.commission_policy_id, row.gross, row.discount, refunded,
     eligible, row.commission_rate_bps, commission, eligible - commission, !!row.is_synthetic]);
  return 'created';
}

/**
 * After a refund on a transaction that already has a commission record, add an adjustment so that
 * record + adjustments = commission on the new eligible amount. Never edits the original record.
 */
export async function adjustCommissionForRefund(db: Db, paymentId: string, refundId: string, actorId: string) {
  const r = await db.query(
    `select cr.id, cr.eligible_sen, cr.rate_bps, cr.commission_sen, p.refunded_sen, cr.refunded_sen as refunded_at_record
       from app.payments p join app.commission_records cr on (cr.order_id = p.order_id or cr.booking_id = p.booking_id)
      where p.id = $1`, [paymentId]);
  if (!r.rowCount) return null;
  const c = r.rows[0];
  const adj = await db.query(`select coalesce(sum(amount_sen),0)::bigint s from app.commission_adjustments where commission_record_id=$1`, [c.id]);
  const extraRefund = Math.max(0, c.refunded_sen - c.refunded_at_record);
  const newEligible = Math.max(0, c.eligible_sen - extraRefund);
  const target = commissionSen(newEligible, c.rate_bps);
  const delta = target - (c.commission_sen + adj.rows[0].s);
  if (delta === 0) return 0;
  await db.query(`insert into app.commission_adjustments (commission_record_id, amount_sen, reason, refund_id, created_by) values ($1,$2,$3,$4,$5)`,
    [c.id, delta, 'Refund after commission', refundId, actorId]);
  return delta;
}

export async function outstandingFor(db: Db, businessId: string) {
  const r = await db.query(`select commission_sen, adjustments_sen, settled_sen, outstanding_sen from app.business_commission_balance where business_id=$1`, [businessId]);
  return r.rows[0] ?? { commission_sen: 0, adjustments_sen: 0, settled_sen: 0, outstanding_sen: 0 };
}

// ── Policies (admin) ───────────────────────────────────────────────────

export async function createPolicy(db: Db, actor: Actor, p: { label: string; rateBps: number; universityId: string | null; categoryId: string | null; effectiveFrom: Date; isSynthetic: boolean }) {
  assertCan(actor, 'commission.manage', null);
  if (!Number.isInteger(p.rateBps) || p.rateBps < 0 || p.rateBps > 5000) throw invalid('Rate must be 0–50% (0–5000 basis points).');
  // Close the currently open policy at the same scope so ranges don't overlap.
  await db.query(
    `update app.commission_policies set effective_to = $1
      where effective_to is null and effective_from < $1 and university_id is not distinct from $2 and category_id is not distinct from $3 and is_synthetic = $4`,
    [p.effectiveFrom, p.universityId, p.categoryId, p.isSynthetic]);
  const r = await db.query(
    `insert into app.commission_policies (label, rate_bps, university_id, category_id, effective_from, is_synthetic, created_by)
     values ($1,$2,$3,$4,$5,$6,$7) returning id`,
    [p.label.trim(), p.rateBps, p.universityId, p.categoryId, p.effectiveFrom, p.isSynthetic, actor.id]);
  await audit(db, { actorId: actor.id, action: 'commission.policy_created', entityType: 'commission_policy', entityId: r.rows[0].id, details: p });
  return r.rows[0].id as string;
}

// ── Settlements ────────────────────────────────────────────────────────

export async function submitSettlement(db: Db, actor: Actor, businessId: string, amountSen: number, reference: string, evidenceMediaId: string | null) {
  assertBusinessMember(actor, businessId);
  if (!Number.isSafeInteger(amountSen) || amountSen <= 0) throw invalid('Enter the amount you paid.');
  const bal = await outstandingFor(db, businessId);
  const pending = await db.query(`select coalesce(sum(amount_sen),0)::bigint s from app.settlements where business_id=$1 and status='submitted'`, [businessId]);
  if (amountSen > bal.outstanding_sen - pending.rows[0].s) throw invalid('That is more than your outstanding commission (including settlements awaiting review).');
  const b = await db.query(`select university_id from app.seller_businesses where id=$1`, [businessId]);
  const r = await db.query(
    `insert into app.settlements (public_ref, business_id, university_id, amount_sen, reference_text, evidence_media_id, submitted_by)
     values ($1,$2,$3,$4,$5,$6,$7) returning id, public_ref`,
    [publicRef('ST'), businessId, b.rows[0].university_id, amountSen, reference.trim(), evidenceMediaId, actor.id]);
  await audit(db, { actorId: actor.id, action: 'settlement.submitted', entityType: 'settlement', entityId: r.rows[0].id, universityId: b.rows[0].university_id, details: { amountSen } });
  return r.rows[0] as { id: string; public_ref: string };
}

/** Confirm (allocating oldest-first to commission records with remaining balance) or reject. */
export async function reviewSettlement(db: Db, actor: Actor, settlementId: string, decision: 'confirmed' | 'rejected', note: string | null) {
  const s = await db.query(`select * from app.settlements where id=$1 for update`, [settlementId]);
  if (!s.rowCount) throw notFound();
  const st = s.rows[0];
  assertCan(actor, 'settlement.review', st.university_id);
  if (st.status !== 'submitted') throw conflict('This settlement has already been reviewed.');
  if (decision === 'rejected' && !note?.trim()) throw invalid('Explain why the settlement was rejected.');
  if (decision === 'confirmed') {
    // Serialise confirmations per business (the ledger itself is not updatable by the app role).
    await db.query(`select 1 from app.seller_businesses where id=$1 for update`, [st.business_id]);
    const recs = await db.query(
      `select cr.id, cr.commission_sen + coalesce((select sum(amount_sen) from app.commission_adjustments a where a.commission_record_id = cr.id),0)
                - coalesce((select sum(al.amount_sen) from app.settlement_allocations al join app.settlements x on x.id = al.settlement_id
                             where al.commission_record_id = cr.id and x.status = 'confirmed'),0) as remaining
         from app.commission_records cr where cr.business_id = $1 order by cr.created_at, cr.id`, [st.business_id]);
    let left = st.amount_sen;
    const totalRemaining = recs.rows.reduce((a, r) => a + Math.max(0, r.remaining), 0);
    if (left > totalRemaining) throw conflict('Settlement exceeds the outstanding commission; reject it or ask the seller to resubmit.');
    for (const rec of recs.rows) {
      if (left === 0) break;
      const take = Math.min(left, Math.max(0, rec.remaining));
      if (take > 0) {
        await db.query(`insert into app.settlement_allocations (settlement_id, commission_record_id, amount_sen) values ($1,$2,$3)`, [settlementId, rec.id, take]);
        left -= take;
      }
    }
  }
  await db.query(`update app.settlements set status=$2, reviewed_by=$3, reviewed_at=now(), review_note=$4 where id=$1`, [settlementId, decision, actor.id, note]);
  await audit(db, { actorId: actor.id, action: `settlement.${decision}`, entityType: 'settlement', entityId: settlementId, universityId: st.university_id, details: { note, amountSen: st.amount_sen } });
  await notifyBusiness(db, st.business_id, 'payment_update', `Commission settlement ${st.public_ref} ${decision}`, note ?? undefined, '/studio/finance');
}

/**
 * Reconciliation: for each business, compare independent sums. Any non-empty `issues` list is a
 * discrepancy that needs investigation.
 */
export async function reconcile(db: Db, actor: Actor) {
  const scope = scopeFor(actor, 'settlement.review');
  if (scope !== 'all' && scope.length === 0) return [];
  const r = await db.query(
    `select b.id, b.name, b.university_id,
            coalesce((select sum(commission_sen) from app.commission_records where business_id=b.id),0)::bigint as commission,
            coalesce((select sum(a.amount_sen) from app.commission_adjustments a join app.commission_records c on c.id=a.commission_record_id where c.business_id=b.id),0)::bigint as adjustments,
            coalesce((select sum(amount_sen) from app.settlements where business_id=b.id and status='confirmed'),0)::bigint as settled,
            coalesce((select sum(al.amount_sen) from app.settlement_allocations al join app.settlements s on s.id=al.settlement_id where s.business_id=b.id and s.status='confirmed'),0)::bigint as allocated,
            (select outstanding_sen from app.business_commission_balance v where v.business_id=b.id) as outstanding,
            coalesce((select count(*) from app.commission_records cr
                       where cr.business_id=b.id and cr.commission_sen <> (case when cr.eligible_sen <= 0 then 0 else floor((cr.eligible_sen::numeric * cr.rate_bps) / 10000 + 0.5) end)),0)::int as bad_rounding,
            coalesce((select count(*) from app.orders o join app.payments p on p.order_id=o.id
                       where o.business_id=b.id and o.status='completed' and p.status='confirmed' and o.commission_policy_id is not null
                         and not exists (select 1 from app.commission_records cr where cr.order_id=o.id)),0)::int as missing_order_records,
            coalesce((select count(*) from app.bookings k join app.payments p on p.booking_id=k.id
                       where k.business_id=b.id and k.status='completed' and p.status='confirmed' and k.commission_policy_id is not null
                         and not exists (select 1 from app.commission_records cr where cr.booking_id=k.id)),0)::int as missing_booking_records
       from app.seller_businesses b
      where ($1::uuid[] is null or b.university_id = any($1::uuid[]))
      order by b.name`, [scope === 'all' ? null : scope]);
  return r.rows.map((x) => {
    const issues: string[] = [];
    if (x.settled !== x.allocated) issues.push('Confirmed settlements do not equal their allocations');
    if (x.commission + x.adjustments - x.allocated !== x.outstanding) issues.push('Outstanding balance does not match ledger');
    if (x.bad_rounding > 0) issues.push(`${x.bad_rounding} record(s) with a commission that does not match its rate`);
    if (x.missing_order_records + x.missing_booking_records > 0) issues.push(`${x.missing_order_records + x.missing_booking_records} eligible transaction(s) without a commission record`);
    if (x.allocated > x.commission + x.adjustments) issues.push('More settled than owed');
    return { ...x, issues };
  });
}
