import { read } from '@/lib/db';
import { getActor } from '@/lib/session';
import { can, isAdmin, isModeratorAnywhere } from '@/server/actor';
import { exportRows, scopeOf } from '@/server/admin-queries';
import { reconcile } from '@/server/commission';
import { senToDecimal } from '@/lib/money';

const PERM = { payments: 'payment.review', commission: 'commission.manage', audit: 'audit.read', reconciliation: 'settlement.review' } as const;
type Kind = keyof typeof PERM;

/** Neutralise spreadsheet formula injection and quote every cell. */
function cell(v: unknown): string {
  let s = v === null || v === undefined ? '' : v instanceof Date ? v.toISOString() : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}
function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return 'no rows\r\n';
  const cols = Object.keys(rows[0]);
  return [cols.map(cell).join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n') + '\r\n';
}
/** Money columns (…_sen) exported as RM decimals with an _rm suffix. */
function money(rows: Record<string, unknown>[]) {
  return rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => (k.endsWith('_sen') && typeof v === 'number' ? [k.replace(/_sen$/, '_rm'), senToDecimal(v)] : [k, v]))));
}

export async function GET(_req: Request, ctx: { params: Promise<{ kind: string }> }) {
  const { kind } = await ctx.params;
  if (!(kind in PERM)) return new Response('Not found', { status: 404 });
  const actor = await getActor();
  if (!actor || !(isAdmin(actor) || isModeratorAnywhere(actor))) return new Response('Not found', { status: 404 });
  const perm = PERM[kind as Kind];
  const scope = scopeOf(actor, perm);
  if (scope !== null && scope.length === 0 && !can(actor, perm, null)) return new Response('Forbidden', { status: 403 });
  const rows = await read({ userId: actor.id }, async (db) => {
    if (kind === 'reconciliation') {
      return (await reconcile(db, actor)).map((r) => ({ business: r.name, commission_sen: r.commission, adjustments_sen: r.adjustments, settled_sen: r.settled, allocated_sen: r.allocated, outstanding_sen: r.outstanding, issues: r.issues.join('; ') }));
    }
    return exportRows(db, kind as 'payments' | 'commission' | 'audit', scope);
  });
  const date = new Date().toISOString().slice(0, 10);
  return new Response(toCsv(money(rows)), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="unihub-${kind}-${date}.csv"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
