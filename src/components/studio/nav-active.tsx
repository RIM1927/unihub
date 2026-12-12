'use client';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { Shell, type NavItem } from '@/components/shell';

/** Shell wrapper that highlights the current section (layouts don't receive the pathname). */
export function StudioNavActive({ nav, title, subtitle, children }: { nav: NavItem[]; title: string; subtitle?: ReactNode; children: ReactNode }) {
  const path = usePathname();
  const active = [...nav].sort((a, b) => b.href.length - a.href.length).find((n) => path === n.href || path.startsWith(n.href + '/'))?.href;
  return <Shell title={title} subtitle={subtitle} nav={nav} active={active}>{children}</Shell>;
}
