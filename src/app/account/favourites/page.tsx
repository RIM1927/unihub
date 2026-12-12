import Link from 'next/link';
import { requireActor } from '@/lib/session';
import { q } from '@/lib/db';
import { EmptyState, PageHeader, Price } from '@/components/ui';
import { ActionButton } from '@/components/forms';
import { favouriteAction, saveBusinessAction } from '@/actions/buyer';

export const metadata = { title: 'Saved' };

const listingSql = (table: string, order: string) =>
  `select l.id, l.title, l.slug, l.base_price_sen, b.slug as bslug, b.name as bname, u.slug as uslug, l.status
     from app.${table} f join app.listings l on l.id=f.listing_id join app.seller_businesses b on b.id=l.business_id join app.universities u on u.id=l.university_id
    where f.user_id=$1 order by ${order} limit 30`;

export default async function Saved() {
  const actor = await requireActor('/account/favourites');
  const [favs, biz, recent] = await Promise.all([
    q(listingSql('favourites', 'f.created_at desc'), [actor.id]),
    q(`select b.id, b.name, b.slug, u.slug as uslug, b.description from app.saved_businesses s join app.seller_businesses b on b.id=s.business_id join app.universities u on u.id=b.university_id where s.user_id=$1 order by s.created_at desc`, [actor.id]),
    q(listingSql('recently_viewed', 'f.viewed_at desc'), [actor.id]),
  ]);
  const Row = ({ l, fav }: { l: Record<string, any>; fav?: boolean }) => (
    <li className="flex items-center justify-between gap-4 border-b border-line py-3">
      <span><Link className="font-semibold hover:underline" href={`/campus/${l.uslug}/${l.bslug}/${l.slug}`}>{l.title}</Link> <span className="text-sm text-muted">· {l.bname}{l.status !== 'active' ? ' · unavailable' : ''}</span></span>
      <span className="flex items-center gap-3"><Price sen={l.base_price_sen} />{fav && <ActionButton action={favouriteAction} fields={{ listingId: l.id }} label="Remove" className="btn btn-quiet btn-sm" />}</span>
    </li>
  );
  return (
    <>
      <PageHeader eyebrow="Saved" title="Favourites and saved businesses" />
      <section><h2 className="text-xl">Favourite listings</h2>
        {favs.rows.length ? <ul>{favs.rows.map((l) => <Row key={l.id} l={l} fav />)}</ul> : <EmptyState title="No favourites yet">Tap “Save” on any listing to keep it here.</EmptyState>}</section>
      <section className="mt-12"><h2 className="text-xl">Saved businesses</h2>
        {biz.rows.length ? <ul>{biz.rows.map((b) => <li key={b.id} className="flex items-center justify-between gap-4 border-b border-line py-3"><Link className="font-semibold hover:underline" href={`/campus/${b.uslug}/${b.slug}`}>{b.name}</Link><ActionButton action={saveBusinessAction} fields={{ businessId: b.id }} label="Remove" className="btn btn-quiet btn-sm" /></li>)}</ul>
          : <p className="mt-2 text-muted">None saved.</p>}</section>
      <section className="mt-12"><h2 className="text-xl">Recently viewed</h2>
        {recent.rows.length ? <ul>{recent.rows.map((l) => <Row key={l.id} l={l} />)}</ul> : <p className="mt-2 text-muted">Nothing yet.</p>}</section>
    </>
  );
}
