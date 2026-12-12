import Link from 'next/link';
import { Wordmark } from './brand';

export function SiteFooter() {
  const cols: [string, [string, string][]][] = [
    ['Marketplace', [['Campuses', '/campuses'], ['How it works', '/how-it-works'], ['Become a seller', '/become-a-seller'], ['FAQ', '/faq']]],
    ['UniHub', [['About', '/about'], ['Meet the founders', '/founders'], ['Contact', '/contact']]],
    ['Policies', [['Community guidelines', '/community-guidelines'], ['Privacy policy', '/legal/privacy'], ['Terms of service', '/legal/terms']]],
  ];
  return (
    <footer className="mt-24 bg-navy text-steel">
      <div className="wrap grid gap-12 py-16 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <Wordmark inverted />
          <p className="mt-5 max-w-xs font-display text-2xl leading-tight text-ivory">Big ideas. Right on campus.</p>
          <p className="mt-4 max-w-xs text-sm">Discover. Support. Connect. A marketplace for student businesses at Malaysian universities.</p>
        </div>
        {cols.map(([title, links]) => (
          <nav key={title} aria-label={title}>
            <p className="eyebrow !text-steel/70">{title}</p>
            <ul className="mt-4 space-y-2">
              {links.map(([l, h]) => <li key={h}><Link href={h} className="text-ivory hover:underline underline-offset-4">{l}</Link></li>)}
            </ul>
          </nav>
        ))}
      </div>
      <div className="wrap flex flex-col gap-2 border-t border-white/15 py-6 text-[0.8125rem] md:flex-row md:justify-between">
        <p>University names appear as a directory only. UniHub has no partnership with, or endorsement from, any listed university.</p>
        <p>UniHub does not hold payments. Cash and DuitNow QR go directly to sellers.</p>
      </div>
    </footer>
  );
}
