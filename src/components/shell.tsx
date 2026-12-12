import Link from 'next/link';
import type { ReactNode } from 'react';

export interface NavItem { href: string; label: string; count?: number }

/**
 * Workspace layout for Account, Business Studio and Administration: a quiet left rail on desktop,
 * a horizontally scrollable tab row on mobile. Dense and utilitarian by design.
 */
export function Shell({ title, subtitle, nav, children, active }: { title: string; subtitle?: ReactNode; nav: NavItem[]; children: ReactNode; active?: string }) {
  return (
    <div className="wrap py-8 md:py-10">
      <div className="grid gap-8 lg:grid-cols-[13.5rem_1fr]">
        <aside>
          <p className="eyebrow">{title}</p>
          {subtitle && <div className="mt-1 text-sm text-muted">{subtitle}</div>}
          <nav aria-label={title} className="-mx-4 mt-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
            <ul className="flex gap-1 lg:flex-col lg:gap-0">
              {nav.map((n) => {
                const on = active === n.href;
                return (
                  <li key={n.href}>
                    <Link href={n.href} aria-current={on ? 'page' : undefined}
                      className={`flex items-center justify-between gap-3 whitespace-nowrap border-b-2 px-3 py-2 text-[0.9375rem] lg:border-b-0 lg:border-l-2 ${on ? 'border-navy font-bold text-navy lg:bg-white' : 'border-transparent text-ink hover:border-line-strong'}`}>
                      {n.label}
                      {!!n.count && <span className="rounded-xs bg-navy px-1.5 text-[0.6875rem] font-bold text-ivory tabular">{n.count}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
