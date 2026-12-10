'use client';
import { usePathname } from 'next/navigation';
import { Shell, type NavItem } from '@/components/shell';

/** Marks the current section in the workspace rail (longest matching prefix). */
export function AccountNavActive({ nav, title, subtitle, children }: { nav: NavItem[]; title: string; subtitle?: string; children: React.ReactNode }) {
  const path = usePathname();
  const active = nav.map((n) => n.href).filter((h) => path === h || path.startsWith(h + '/')).sort((a, b) => b.length - a.length)[0];
  return <Shell title={title} subtitle={subtitle} nav={nav} active={active}>{children}</Shell>;
}
