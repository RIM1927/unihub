'use client';
import { useEffect, useRef, type ReactNode } from 'react';

/** <details> that starts open on wide screens and collapsed on phones, so filters don't push results off-screen. */
export function ResponsiveDetails({ summary, children, minWidth = 1024, forceOpen = false }: { summary: ReactNode; children: ReactNode; minWidth?: number; forceOpen?: boolean }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (ref.current && (forceOpen || window.matchMedia(`(min-width: ${minWidth}px)`).matches)) ref.current.open = true;
  }, [minWidth, forceOpen]);
  return (
    <details ref={ref} className="group">
      <summary className="btn btn-secondary w-full cursor-pointer list-none lg:hidden">{summary}</summary>
      <div className="mt-4 space-y-5 lg:mt-0">{children}</div>
    </details>
  );
}
