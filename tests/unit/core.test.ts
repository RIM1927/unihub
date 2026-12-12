import { describe, expect, it } from 'vitest';
import { commissionSen, formatRM, parseRinggit, senToDecimal, bpsToPercent } from '@/lib/money';
import { localToUtc, localDateOf, weekdayOf } from '@/lib/time';
import { generateSlots } from '@/server/slots';
import { can, scopeFor, type Actor } from '@/server/actor';
import { buildListingQuery } from '@/server/catalog';
import { sniff } from '@/server/storage';

describe('money', () => {
  it('parses ringgit exactly', () => {
    expect(parseRinggit('12')).toBe(1200);
    expect(parseRinggit('12.5')).toBe(1250);
    expect(parseRinggit('RM 0.07')).toBe(7);
    expect(parseRinggit('1,234.56')).toBe(123456);
    expect(parseRinggit('12.345')).toBeNull();
    expect(parseRinggit('-1')).toBeNull();
    expect(parseRinggit('abc')).toBeNull();
  });
  it('formats sen without floats', () => {
    expect(formatRM(0)).toBe('RM 0.00');
    expect(formatRM(5)).toBe('RM 0.05');
    expect(formatRM(123456789)).toBe('RM 1,234,567.89');
    expect(formatRM(-120)).toBe('-RM 1.20');
    expect(senToDecimal(1050)).toBe('10.50');
    expect(() => formatRM(1.5)).toThrow();
  });
  it('rounds commission half up, exactly', () => {
    expect(commissionSen(1000, 500)).toBe(50);
    expect(commissionSen(10, 500)).toBe(1);   // 0.5 → 1
    expect(commissionSen(9, 500)).toBe(0);    // 0.45 → 0
    expect(commissionSen(999, 750)).toBe(75); // 74.925 → 75
    expect(commissionSen(1250, 500)).toBe(63);
    expect(commissionSen(0, 500)).toBe(0);
    expect(commissionSen(Number.MAX_SAFE_INTEGER, 5000)).toBe(Math.round(Number.MAX_SAFE_INTEGER / 2));
    expect(() => commissionSen(100, 6000)).toThrow();
    expect(bpsToPercent(500)).toBe('5%');
    expect(bpsToPercent(250)).toBe('2.5%');
  });
  it('matches the SQL rounding for 10,000 random cases', () => {
    for (let i = 0; i < 10000; i++) {
      const e = Math.floor(Math.random() * 10_000_000), r = Math.floor(Math.random() * 5001);
      const sqlStyle = Number((BigInt(e) * BigInt(r) * 2n + 10000n) / 20000n); // floor(x/10000 + 0.5)
      expect(commissionSen(e, r)).toBe(e === 0 ? 0 : sqlStyle);
    }
  });
});

describe('time (Asia/Kuala_Lumpur)', () => {
  it('converts local wall time to UTC', () => {
    expect(localToUtc('2027-01-10', '09:00').toISOString()).toBe('2027-01-10T01:00:00.000Z');
    expect(localToUtc('2027-01-10', '00:30').toISOString()).toBe('2027-01-09T16:30:00.000Z');
    expect(localDateOf(new Date('2027-01-09T16:30:00Z'))).toBe('2027-01-10');
    expect(weekdayOf('2027-01-10')).toBe(0); // Sunday
  });
});

describe('slot generation', () => {
  const base = { hours: [{ weekday: 0, start: '09:00', end: '12:00' }], breaks: [], blocked: [], busy: [], durationMinutes: 60, bufferMinutes: 0, stepMinutes: 30, minNoticeMinutes: 0, maxDaysAhead: 30 };
  const now = new Date('2027-01-08T00:00:00Z');
  it('steps through working hours', () => {
    expect(generateSlots({ ...base, date: '2027-01-10', now }).map((s) => s.label)).toEqual(['09:00', '09:30', '10:00', '10:30', '11:00']);
  });
  it('skips breaks, busy ranges, buffers and blocked dates', () => {
    expect(generateSlots({ ...base, date: '2027-01-10', now, breaks: [{ weekday: 0, start: '10:00', end: '10:30' }] }).map((s) => s.label)).toEqual(['09:00', '10:30', '11:00']);
    const busy = [{ start: localToUtc('2027-01-10', '10:00'), end: localToUtc('2027-01-10', '11:00') }];
    expect(generateSlots({ ...base, date: '2027-01-10', now, busy }).map((s) => s.label)).toEqual(['09:00', '11:00']);
    expect(generateSlots({ ...base, date: '2027-01-10', now, busy, bufferMinutes: 30 }).map((s) => s.label)).toEqual(['11:00']);
    expect(generateSlots({ ...base, date: '2027-01-10', now, blocked: [{ startsOn: '2027-01-09', endsOn: '2027-01-11' }] })).toEqual([]);
  });
  it('enforces minimum notice and the booking horizon', () => {
    const near = new Date(localToUtc('2027-01-10', '09:10').getTime());
    expect(generateSlots({ ...base, date: '2027-01-10', now: near, minNoticeMinutes: 60 }).map((s) => s.label)).toEqual(['10:30', '11:00']);
    expect(generateSlots({ ...base, date: '2027-03-01', now, maxDaysAhead: 30 })).toEqual([]);
    expect(generateSlots({ ...base, date: '2027-01-07', now })).toEqual([]);
  });
});

describe('permissions', () => {
  const mk = (grants: Record<string, string[]>): Actor => ({ id: 'u', email: '', displayName: '', emailVerified: true, suspended: false, browsingUniversityId: null, roles: [], grants, memberships: [], businesses: [] });
  it('scopes moderator permissions to their university', () => {
    const mod = mk({ 'verification.review': ['A'] });
    expect(can(mod, 'verification.review', 'A')).toBe(true);
    expect(can(mod, 'verification.review', 'B')).toBe(false);
    expect(can(mod, 'verification.review', null)).toBe(false);
    expect(can(mod, 'commission.manage', null)).toBe(false);
    expect(scopeFor(mod, 'verification.review')).toEqual(['A']);
    const adm = mk({ 'verification.review': ['*'] });
    expect(can(adm, 'verification.review', 'B')).toBe(true);
    expect(scopeFor(adm, 'verification.review')).toBe('all');
  });
});

describe('marketplace query builder', () => {
  it('parameterises every user value (no SQL injection surface)', () => {
    const evil = "'; drop table app.users; --";
    const { sql, params } = buildListingQuery({ universityId: 'U', q: evil, category: evil, minPriceSen: 100, maxPriceSen: 900, minRating: 4, sort: 'price_asc', page: 2 });
    expect(sql).not.toContain('drop table');
    expect(params).toContain(evil);
    expect(sql).toContain('order by l.base_price_sen asc');
    expect(sql).toMatch(/offset 24/);
  });
  it('caps page size', () => {
    expect(buildListingQuery({ universityId: 'U', pageSize: 1000 }).size).toBe(60);
  });
});

describe('upload sniffing', () => {
  it('identifies files by content, not by name', () => {
    expect(sniff(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))?.mime).toBe('image/jpeg');
    expect(sniff(Buffer.from('%PDF-1.7 xxxxxxx'))?.kind).toBe('pdf');
    expect(sniff(Buffer.from('<svg onload=alert(1)>xxxx'))).toBeNull();
    expect(sniff(Buffer.from('<html><script>xx</script>'))).toBeNull();
  });
});

import { safeNext } from '@/lib/safe-next';
describe('safeNext', () => {
  it('keeps same-origin paths', () => {
    expect(safeNext('/account/orders?x=1')).toBe('/account/orders?x=1');
  });
  it.each(['//evil.com', '/\\evil.com', 'https://evil.com', 'evil', '', '/a\nb'])('rejects %j', (v) => {
    expect(safeNext(v)).toBe('/account');
  });
  it('uses the given fallback', () => {
    expect(safeNext(null, '/campus/aiu')).toBe('/campus/aiu');
  });
});
