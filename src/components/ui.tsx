import Link from 'next/link';
import type { ReactNode } from 'react';
import { formatRM } from '@/lib/money';

export function Price({ sen, className = '' }: { sen: number | null | undefined; className?: string }) {
  if (sen === null || sen === undefined) return <span className={className}>Quoted</span>;
  return <span className={`price tabular ${className}`}>{formatRM(sen)}</span>;
}

const STATUS_TONE: Record<string, 'ok' | 'warn' | 'danger' | 'neutral' | 'solid'> = {
  approved: 'ok', confirmed: 'ok', completed: 'ok', active: 'ok', actioned: 'ok', resolved_buyer: 'ok', resolved_seller: 'ok', accepted: 'ok', quoted: 'neutral',
  pending: 'warn', pending_acceptance: 'warn', pending_approval: 'warn', submitted: 'warn', open: 'warn', requested: 'warn', draft: 'neutral', paused: 'neutral',
  preparing: 'neutral', ready_for_pickup: 'solid', out_for_delivery: 'solid',
  rejected: 'danger', cancelled: 'danger', cancelled_by_buyer: 'danger', cancelled_by_seller: 'danger', declined: 'danger', expired: 'danger', failed: 'danger',
  disputed: 'danger', refunded: 'neutral', suspended: 'danger', removed: 'danger', no_show: 'danger', revoked: 'danger', withdrawn: 'neutral', dismissed: 'neutral', closed: 'neutral',
};
const GLYPH = { ok: '✓', warn: '◷', danger: '✕', neutral: '•', solid: '→' } as const;

export function StatusTag({ status, label }: { status: string; label?: string }) {
  const tone = STATUS_TONE[status] ?? 'neutral';
  return (
    <span className={`tag tag-${tone}`}>
      <span aria-hidden="true">{GLYPH[tone]}</span>
      {label ?? status.replace(/_/g, ' ')}
    </span>
  );
}

export function DemoTag({ title = 'Synthetic demonstration data — not a real business or person' }: { title?: string }) {
  return <span className="tag tag-demo" title={title}>Demo data</span>;
}

export function VerifiedBadges({ verifiedStudent, verifiedBusiness }: { verifiedStudent?: boolean; verifiedBusiness?: boolean }) {
  return (
    <span className="inline-flex flex-wrap gap-1.5">
      {verifiedStudent && <span className="tag tag-ok" title="Seller holds a verified student affiliation with this university">✓ Verified student</span>}
      {verifiedBusiness && <span className="tag tag-solid" title="Business reviewed and approved by UniHub moderators">✓ Verified business</span>}
    </span>
  );
}

export function PageHeader({ eyebrow, title, children, actions }: { eyebrow?: string; title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-col gap-4 border-b-2 border-navy pb-5 md:flex-row md:items-end md:justify-between">
      <div>
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h1 className="text-3xl md:text-4xl">{title}</h1>
        {children && <div className="mt-2 max-w-2xl text-muted">{children}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="border border-dashed border-line-strong px-6 py-10 text-center">
      <p className="font-display text-xl text-navy">{title}</p>
      {children && <div className="mx-auto mt-2 max-w-md text-muted">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="border-t-2 border-navy pt-3">
      <p className="eyebrow">{label}</p>
      <p className="mt-1 font-display text-3xl text-navy tabular">{value}</p>
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

export function Field({ label, name, hint, error, children }: { label: string; name: string; hint?: string; error?: string; children?: ReactNode }) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      {children}
      {hint && <p className="hint" id={`${name}-hint`}>{hint}</p>}
      {error && <p className="field-error" id={`${name}-error`} role="alert">{error}</p>}
    </div>
  );
}

export function KeyValue({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-6 gap-y-2 text-[0.9375rem]">
      {items.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted">{k}</dt>
          <dd className="font-semibold text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Pagination({ page, hasMore, makeHref }: { page: number; hasMore: boolean; makeHref: (p: number) => string }) {
  if (page === 1 && !hasMore) return null;
  return (
    <nav aria-label="Pagination" className="mt-8 flex items-center justify-between border-t border-line pt-4">
      {page > 1 ? <Link className="btn btn-secondary btn-sm" href={makeHref(page - 1)}>← Previous</Link> : <span />}
      <span className="text-sm text-muted">Page {page}</span>
      {hasMore ? <Link className="btn btn-secondary btn-sm" href={makeHref(page + 1)}>Next →</Link> : <span />}
    </nav>
  );
}

/** Shown on every legal page until a qualified lawyer has reviewed it. */
export function LegalDraftBanner() {
  return (
    <div className="notice notice-warn mb-8" role="note">
      <strong>Draft for professional review.</strong> This page has not yet been reviewed by a qualified Malaysian lawyer and must be reviewed before UniHub launches commercially.
    </div>
  );
}
