import Link from 'next/link';

/** UniHub mark: a U and an H sharing one stem. Drawn inline so it inherits no external asset. */
export function Mark({ size = 32, title = 'UniHub' }: { size?: number; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className="shrink-0" {...(title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true })}>
      <rect width="32" height="32" rx="3" fill="#101D42" />
      <path fill="#F8F7F4" d="M6 7h3.5v11.5a3 3 0 0 0 3 3h0.5V7h3.5v18H12.5A6.5 6.5 0 0 1 6 18.5z" />
      <path fill="#F8F7F4" d="M16.5 14.25h6v3.5h-6z" />
      <path fill="#DCE5F0" d="M22.5 7H26v18h-3.5z" />
    </svg>
  );
}

export function Wordmark({ href = '/', inverted = false }: { href?: string; inverted?: boolean }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5" aria-label="UniHub home">
      <Mark size={30} title="" />
      <span className={`font-display text-[1.375rem] font-semibold tracking-[-0.03em] ${inverted ? 'text-ivory' : 'text-navy'}`}>
        Uni<span className="font-bold">Hub</span>
      </span>
    </Link>
  );
}
