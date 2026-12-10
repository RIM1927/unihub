# Financial System

## Principles
- UniHub **does not receive, hold or move money**. Cash and DuitNow QR payments go from buyer to seller directly.
- UniHub keeps an **auditable record**: payment status, evidence, confirmations, refunds, commission owed, settlements.
- All amounts are integers in sen (`bigint`). Commission rates are integer basis points. No floating-point arithmetic is used for money.
- No integration with DuitNow, PayNet or any bank exists or is claimed. `PaymentProvider` (in `src/server/payments.ts`) is an interface for a future licensed provider; only the manual provider ships.

## Payment lifecycle
```
pending ──seller/reviewer confirms──▶ confirmed ──refund (partial)──▶ confirmed (refunded_sen > 0)
   │                                      │      └─refund (full)──────▶ refunded
   ├──seller: not received──▶ failed      └─dispute opened──▶ disputed ──resolved──▶ confirmed / refunded
   └──order/booking cancelled──▶ failed
```
- Payment status is separate from order/booking status.
- Buyer evidence (reference text, screenshot in private storage) never changes status.
- Only a business member, or a user with `payment.review` for that university, can confirm; buyers can never confirm their own payment. Confirmation issues a receipt number and is idempotent (`already_confirmed`), proven with 5 concurrent confirmations.
- Refunds are validated against `amount − refunded`; full refund sets `refunded`.

## Commission
- **Policy:** `commission_policies` (rate_bps, optional university/category scope, effective dates, `is_synthetic`). The most specific active policy applies. Synthetic policies are ignored in production unless `ALLOW_SYNTHETIC_COMMISSION=1`. The seed contains only a synthetic 5% "DEVELOPMENT ONLY" policy; **no commercial rate exists** (pending founder decision D-01).
- **Snapshot:** policy id and rate are stored on the order/booking at placement; later policy changes don't affect it (tested).
- **When:** a commission record is created once the transaction is `completed` **and** its payment is `confirmed` (whichever happens second). Unique per order/booking.
- **Base:** subtotal − discount − refunds (seller delivery fees excluded).
- **Rounding:** round half up to the sen: `floor(eligible × bps / 10000 + 0.5)`; implemented with BigInt (TS) and `numeric` (SQL); 10,000 random cases cross-checked.
- **Immutability:** `commission_records`, `commission_adjustments`, `refunds`, `payment_events`, `order_events`, `audit_logs` reject UPDATE/DELETE via triggers; the app role also lacks UPDATE/DELETE privileges on the ledgers.
- **Refund after commission:** an adjustment row brings record + adjustments to the commission on the new eligible amount (e.g. RM 20 → RM 15 at 5%: −25 sen).

## Seller settlement
Commission is a balance the seller owes: `outstanding = Σ records + Σ adjustments − Σ confirmed allocations` (view `business_commission_balance`).
1. Seller pays UniHub outside the platform and submits amount + reference (+ optional evidence). Amount cannot exceed outstanding minus pending submissions.
2. A reviewer with `settlement.review` confirms or rejects (with note). Confirmation allocates the amount to commission records oldest-first, under a business-row lock.
3. Notifications and audit entries are written for each step.
UniHub's own receiving account is not set up (D-03).

## Reconciliation
`reconcile()` (admin → Reconciliation, CSV export) checks per business:
- confirmed settlements = their allocations;
- outstanding = commission + adjustments − allocations;
- every commission matches its rate (recomputed in SQL);
- no completed + confirmed transaction with a policy lacks a record;
- never more settled than owed.
A test corrupts a record (bypassing triggers as the owner) and confirms reconciliation flags it.

## Exports
- Seller: `/studio/export?b=&kind=transactions|commission&from&to` (business members only).
- Admin: `/admin/export/{payments|commission|reconciliation|audit}` (scoped by permission).
CSV cells beginning with `= + - @` are prefixed to prevent spreadsheet formula injection.

## Tested scenarios (real PostgreSQL)
Duplicate concurrent confirmations · partial and full refunds · over-refund rejection · cancelled transactions · commission rounding · policy changes · concurrent purchases · unauthorized confirmation · ledger immutability · settlement over-payment rejection · reconciliation of a tampered ledger.
