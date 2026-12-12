import { read } from '@/lib/db';
import { getSession } from '@/lib/session';
import { exportCommission, exportTransactions } from '@/server/studio-queries';
import { senToDecimal } from '@/lib/money';
import { addDays, localDateOf } from '@/lib/time';
import { UUID_RE } from '@/lib/action';
import { csvCell } from '@/components/studio/csv';

const D = /^\d{4}-\d{2}-\d{2}$/;

const money = (n: number | null | undefined) => (n === null || n === undefined ? '' : senToDecimal(Number(n)));

export async function GET(req: Request) {
  const s = await getSession();
  if (!s) return new Response('Sign in required', { status: 401 });
  const url = new URL(req.url);
  const b = url.searchParams.get('b') ?? '';
  if (!UUID_RE.test(b) || !s.actor.businesses.some((x) => x.id === b)) return new Response('Not found', { status: 404 });
  const kind = url.searchParams.get('kind') === 'commission' ? 'commission' : 'transactions';
  const today = localDateOf(new Date());
  const to = D.test(url.searchParams.get('to') ?? '') ? url.searchParams.get('to')! : today;
  const from = D.test(url.searchParams.get('from') ?? '') ? url.searchParams.get('from')! : addDays(to, -365);

  let header: string[], lines: unknown[][];
  if (kind === 'transactions') {
    const rows = await read({ userId: s.actor.id }, (db) => exportTransactions(db, b, from, to));
    header = ['reference', 'type', 'date_utc', 'status', 'gross_myr', 'delivery_fee_myr', 'refunded_myr', 'payment_method', 'payment_status', 'commission_myr', 'commission_adjustments_myr', 'seller_net_myr'];
    lines = rows.map((r) => {
      const comm = r.commission_sen === null ? null : Number(r.commission_sen) + Number(r.adjustments_sen);
      const net = Number(r.gross_sen) - Number(r.refunded_sen ?? 0) - (comm ?? 0);
      return [r.ref, r.type, r.date, r.status, money(r.gross_sen), money(r.delivery_fee_sen), money(r.refunded_sen), r.payment_method, r.payment_status, money(r.commission_sen), money(r.adjustments_sen), r.status === 'completed' ? money(net) : ''];
    });
  } else {
    const rows = await read({ userId: s.actor.id }, (db) => exportCommission(db, b, from, to));
    header = ['date_utc', 'reference', 'gross_myr', 'discount_myr', 'refunded_at_record_myr', 'eligible_myr', 'rate_bps', 'commission_myr', 'adjustments_myr', 'seller_net_myr', 'development_test_rate'];
    lines = rows.map((r) => [r.created_at, r.ref, money(r.gross_sen), money(r.discount_sen), money(r.refunded_sen), money(r.eligible_sen), r.rate_bps, money(r.commission_sen), money(r.adjustments_sen), money(r.seller_net_sen), r.is_synthetic_policy ? 'yes' : 'no']);
  }
  const body = '﻿' + [header, ...lines].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
  return new Response(body, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="unihub-${kind}-${from}-to-${to}.csv"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
