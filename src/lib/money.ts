// All money is integer sen (RM 1.00 = 100). No floating-point arithmetic on money.

export type Sen = number;

export function assertSen(v: number, label = 'amount'): Sen {
  if (!Number.isSafeInteger(v)) throw new Error(`${label} must be an integer number of sen`);
  return v;
}

/** Parse a user-entered ringgit string like "12", "12.5", "RM 12.50" into sen, exactly. */
export function parseRinggit(input: string): Sen | null {
  const s = input.trim().replace(/^RM\s*/i, '').replace(/,/g, '');
  const m = s.match(/^(\d{1,7})(?:\.(\d{1,2}))?$/);
  if (!m) return null;
  const whole = Number(m[1]);
  const frac = m[2] ? Number(m[2].padEnd(2, '0')) : 0;
  return whole * 100 + frac;
}

/** Format sen as "RM 12.50" (or "-RM 1.20"). Pure integer arithmetic. */
export function formatRM(sen: Sen): string {
  assertSen(sen);
  const neg = sen < 0;
  const abs = Math.abs(sen);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${neg ? '-' : ''}RM ${grouped}.${frac}`;
}

/** Plain decimal string for CSV exports: 1250 → "12.50". */
export function senToDecimal(sen: Sen): string {
  assertSen(sen);
  const neg = sen < 0;
  const abs = Math.abs(sen);
  return `${neg ? '-' : ''}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/**
 * Commission in sen = round half up (eligible × bps / 10000), computed with BigInt so it is exact.
 * Mirrors the SQL used in reports.
 */
export function commissionSen(eligibleSen: Sen, rateBps: number): Sen {
  assertSen(eligibleSen, 'eligible');
  if (!Number.isInteger(rateBps) || rateBps < 0 || rateBps > 5000) throw new Error('rate_bps out of range');
  if (eligibleSen <= 0) return 0;
  const num = BigInt(eligibleSen) * BigInt(rateBps);
  const q = num / 10000n;
  const r = num % 10000n;
  return Number(r * 2n >= 10000n ? q + 1n : q);
}

export function sumSen(values: Sen[]): Sen {
  return values.reduce((a, b) => assertSen(a + b), 0);
}

export function bpsToPercent(bps: number): string {
  const whole = Math.floor(bps / 100);
  const frac = bps % 100;
  return frac === 0 ? `${whole}%` : `${whole}.${String(frac).padStart(2, '0').replace(/0$/, '')}%`;
}
