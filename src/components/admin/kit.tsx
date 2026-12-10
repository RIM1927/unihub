import 'server-only';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { requireActor } from '@/lib/session';
import { read } from '@/lib/db';
import { can, isAdmin, isModeratorAnywhere, type Actor } from '@/server/actor';
import { queueCounts } from '@/server/admin-queries';
import { Shell, type NavItem } from '@/components/shell';
import { formatDateTime } from '@/lib/time';

export type SP = Promise<Record<string, string | string[] | undefined>>;
export const sp = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';
export const pageNum = (v: string | string[] | undefined) => Math.max(1, Number.parseInt(sp(v) || '1', 10) || 1);

/** Every admin page calls this: signed in, and admin or moderator somewhere — otherwise 404. */
export async function staff(path: string): Promise<Actor> {
  const actor = await requireActor(path);
  if (!isAdmin(actor) && !isModeratorAnywhere(actor)) notFound();
  return actor;
}

const NAV: { href: string; label: string; platformPerm?: string; queue?: 'verifications' | 'businesses' | 'reports' | 'disputes' | 'settlements' }[] = [
  { href: '/admin', label: 'Overview' },
  { href: '/admin/verifications', label: 'Verifications', queue: 'verifications' },
  { href: '/admin/businesses', label: 'Businesses', queue: 'businesses' },
  { href: '/admin/listings', label: 'Listings' },
  { href: '/admin/reviews', label: 'Reviews' },
  { href: '/admin/reports', label: 'Reports', queue: 'reports' },
  { href: '/admin/disputes', label: 'Disputes', queue: 'disputes' },
  { href: '/admin/orders', label: 'Orders' },
  { href: '/admin/bookings', label: 'Bookings' },
  { href: '/admin/payments', label: 'Payments' },
  { href: '/admin/commission', label: 'Commission', platformPerm: 'commission.manage' },
  { href: '/admin/settlements', label: 'Settlements', queue: 'settlements' },
  { href: '/admin/reconciliation', label: 'Reconciliation' },
  { href: '/admin/users', label: 'Users', platformPerm: 'user.manage' },
  { href: '/admin/universities', label: 'Universities' },
  { href: '/admin/categories', label: 'Categories', platformPerm: 'category.manage' },
  { href: '/admin/content', label: 'Content', platformPerm: 'content.manage' },
  { href: '/admin/audit', label: 'Audit log' },
  { href: '/admin/settings', label: 'Settings', platformPerm: 'content.manage' },
];

export async function AdminShell({ actor, active, children }: { actor: Actor; active: string; children: ReactNode }) {
  const counts = await read({ userId: actor.id }, (db) => queueCounts(db, actor));
  const nav: NavItem[] = NAV.filter((n) => !n.platformPerm || can(actor, n.platformPerm, null))
    .map((n) => ({ href: n.href, label: n.label, count: n.queue ? counts[n.queue] : undefined }));
  const role = isAdmin(actor) ? 'Platform administrator' : 'Campus moderator';
  return <Shell title="Administration" subtitle={role} nav={nav} active={active}>{children}</Shell>;
}

export function PlatformOnly() {
  return <p className="notice notice-warn">Not available for campus moderators. This section is limited to platform administrators.</p>;
}

/** GET filter bar. `fields` render as inputs/selects; values persist from the query string. */
export function FilterBar({ action, fields, values }: {
  action: string;
  fields: { name: string; label: string; type?: 'text' | 'date' | 'select'; options?: [string, string][] }[];
  values: Record<string, string>;
}) {
  return (
    <form method="get" action={action} className="mb-6 flex flex-wrap items-end gap-3 border-b border-line pb-5" role="search">
      {fields.map((f) => (
        <div key={f.name} className="min-w-[9rem]">
          <label htmlFor={`f-${f.name}`} className="label !text-sm">{f.label}</label>
          {f.type === 'select' ? (
            <select id={`f-${f.name}`} name={f.name} defaultValue={values[f.name] ?? ''} className="input !min-h-10">
              <option value="">All</option>
              {f.options?.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          ) : (
            <input id={`f-${f.name}`} name={f.name} type={f.type ?? 'search'} defaultValue={values[f.name] ?? ''} className="input !min-h-10" />
          )}
        </div>
      ))}
      <button className="btn btn-primary btn-sm !min-h-10">Apply</button>
      <a href={action} className="btn btn-quiet btn-sm">Reset</a>
    </form>
  );
}

/** Build a pagination href preserving current filters. */
export function hrefWith(base: string, values: Record<string, string>, page: number) {
  const q = new URLSearchParams(Object.entries(values).filter(([, v]) => v));
  if (page > 1) q.set('page', String(page)); else q.delete('page');
  const s = q.toString();
  return s ? `${base}?${s}` : base;
}

export const when = (d: Date | string | null | undefined) => (d ? formatDateTime(d) : '—');
export const pct = (bps: number) => `${(bps / 100).toFixed(2).replace(/\.?0+$/, '')}%`;

export function Timeline({ items }: { items: { at: Date | string; title: string; detail?: string | null; who?: string | null }[] }) {
  if (!items.length) return <p className="text-muted">No events.</p>;
  return (
    <ol className="space-y-3 border-l-2 border-line pl-4">
      {items.map((e, i) => (
        <li key={i}>
          <p className="text-sm font-semibold text-navy">{e.title}</p>
          <p className="text-[0.8125rem] text-muted">{when(e.at)}{e.who ? ` · ${e.who}` : ''}</p>
          {e.detail && <p className="text-sm">{e.detail}</p>}
        </li>
      ))}
    </ol>
  );
}
