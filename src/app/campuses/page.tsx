import { listUniversities } from '@/server/universities';
import { q } from '@/lib/db';
import { chooseCampus } from '@/actions/session';
import { PageHeader } from '@/components/ui';

export const metadata = { title: 'Campus communities' };

export default async function Campuses() {
  const unis = await listUniversities();
  const stats = Object.fromEntries((await q(
    `select u.slug, (select count(*)::int from app.seller_businesses b where b.university_id=u.id and b.status='approved') as b,
            (select count(*)::int from app.listings l where l.university_id=u.id and l.status='active') as l
       from app.universities u`)).rows.map((r) => [r.slug, r]));
  return (
    <div className="wrap py-10">
      <PageHeader eyebrow="Campus communities" title="Pick your campus">
        Each university has its own marketplace. You can browse any campus; buying, booking and selling need a verified affiliation with that university.
      </PageHeader>
      <ul className="grid border-t border-line md:grid-cols-2 md:gap-x-12">
        {unis.map((u) => (
          <li key={u.slug} className="border-b border-line">
            <form action={chooseCampus}>
              <input type="hidden" name="university" value={u.slug} />
              <button className="group grid w-full grid-cols-[1fr_auto] items-baseline gap-4 py-5 text-left">
                <span>
                  <span className="block font-display text-xl font-semibold text-navy group-hover:underline underline-offset-4">{u.name}</span>
                  <span className="text-sm text-muted">{u.short_name}{u.state ? ` · ${u.state}` : ''}</span>
                </span>
                <span className="text-right text-sm text-muted tabular">{stats[u.slug]?.b ?? 0} businesses<br />{stats[u.slug]?.l ?? 0} listings</span>
              </button>
            </form>
          </li>
        ))}
      </ul>
      <p className="mt-8 max-w-2xl text-sm text-muted">
        These universities appear as a starting directory. Listing a university does not mean it has partnered with or endorsed UniHub. Universities that want to discuss moderation or student-verification settings can reach us through the contact page.
      </p>
    </div>
  );
}
