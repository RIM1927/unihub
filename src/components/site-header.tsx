import Link from 'next/link';
import { Wordmark } from './brand';
import { getActor } from '@/lib/session';
import { browsingUniversity } from '@/lib/campus';
import { read } from '@/lib/db';
import { unreadCount } from '@/server/messaging';
import { isAdmin, isModeratorAnywhere } from '@/server/actor';
import { signOut } from '@/actions/session';

export async function SiteHeader() {
  const [actor, campus] = await Promise.all([getActor(), browsingUniversity()]);
  let counts = { cart: 0, unread: 0, notifications: 0 };
  if (actor) {
    counts = await read({ userId: actor.id }, async (db) => ({
      cart: (await db.query(`select coalesce(sum(ci.quantity),0)::int n from app.carts c join app.cart_items ci on ci.cart_id=c.id where c.user_id=$1`, [actor.id])).rows[0].n,
      unread: await unreadCount(db, actor.id),
      notifications: (await db.query(`select count(*)::int n from app.notifications where user_id=$1 and read_at is null`, [actor.id])).rows[0].n,
    }));
  }
  const marketHref = campus ? `/campus/${campus.slug}` : '/campuses';
  const staff = actor && (isAdmin(actor) || isModeratorAnywhere(actor));
  return (
    <header className="border-b border-line bg-ivory">
      <a href="#main" className="skip-link">Skip to content</a>
      <div className="wrap flex h-16 items-center gap-4 md:gap-8">
        <Wordmark />
        <nav aria-label="Primary" className="hidden items-center gap-6 text-[0.9375rem] font-semibold lg:flex">
          <Link href={marketHref} className="hover:underline underline-offset-4">Marketplace</Link>
          <Link href="/how-it-works" className="hover:underline underline-offset-4">How it works</Link>
          <Link href="/become-a-seller" className="hover:underline underline-offset-4">Sell on UniHub</Link>
          <Link href="/about" className="hover:underline underline-offset-4">About</Link>
        </nav>
        <form action="/search" className="ml-auto hidden min-w-0 flex-1 md:flex md:max-w-xs" role="search">
          <label htmlFor="site-q" className="sr-only">Search {campus ? campus.short_name : 'UniHub'}</label>
          <input id="site-q" name="q" type="search" placeholder={campus ? `Search ${campus.short_name}` : 'Search UniHub'} className="input !min-h-10 rounded-r-none" />
          <button className="btn btn-primary !min-h-10 rounded-l-none px-3" aria-label="Search">Go</button>
        </form>
        <div className="ml-auto flex items-center gap-1 md:ml-0">
          <Link href="/campuses" className="hidden rounded-xs border border-line-strong px-2.5 py-1.5 text-sm font-bold text-navy sm:inline-block" title="Change campus">
            {campus ? campus.short_name : 'Pick campus'}
          </Link>
          {actor ? (
            <>
              <IconLink href="/cart" label="Cart" count={counts.cart} />
              <IconLink href="/messages" label="Messages" count={counts.unread} />
              <IconLink href="/notifications" label="Alerts" count={counts.notifications} />
              <details className="relative">
                <summary className="btn btn-quiet cursor-pointer list-none !no-underline" aria-label="Account menu">
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-navy text-sm font-bold text-ivory" aria-hidden="true">{actor.displayName.slice(0, 1).toUpperCase()}</span>
                </summary>
                <div className="absolute right-0 z-40 mt-2 w-60 border border-line bg-white py-2 shadow-[0_12px_32px_-12px_rgb(16_29_66/0.28)]">
                  <p className="truncate px-4 pb-2 text-sm text-muted">{actor.displayName}</p>
                  <MenuLink href="/account">My account</MenuLink>
                  <MenuLink href="/account/orders">Orders</MenuLink>
                  <MenuLink href="/account/bookings">Appointments</MenuLink>
                  <MenuLink href="/studio">{actor.businesses.length ? 'Business Studio' : 'Start selling'}</MenuLink>
                  {staff && <MenuLink href="/admin">Administration</MenuLink>}
                  <MenuLink href="/account/settings">Settings</MenuLink>
                  <form action={signOut} className="border-t border-line mt-2 pt-2"><button className="w-full px-4 py-2 text-left text-[0.9375rem] hover:bg-ivory">Sign out</button></form>
                </div>
              </details>
            </>
          ) : (
            <>
              <Link href="/sign-in" className="btn btn-quiet">Sign in</Link>
              <Link href="/sign-up" className="btn btn-primary btn-sm hidden sm:inline-flex">Join</Link>
            </>
          )}
          <details className="relative lg:hidden">
            <summary className="btn btn-quiet cursor-pointer list-none !no-underline" aria-label="Menu">Menu</summary>
            <nav aria-label="Mobile" className="absolute right-0 z-40 mt-2 w-64 border border-line bg-white py-2 shadow-[0_12px_32px_-12px_rgb(16_29_66/0.28)]">
              <form action="/search" className="flex px-4 pb-3" role="search">
                <label htmlFor="m-q" className="sr-only">Search</label>
                <input id="m-q" name="q" type="search" placeholder="Search" className="input !min-h-10" />
              </form>
              <MenuLink href={marketHref}>Marketplace</MenuLink>
              <MenuLink href="/campuses">{campus ? `Campus: ${campus.short_name}` : 'Choose campus'}</MenuLink>
              <MenuLink href="/how-it-works">How it works</MenuLink>
              <MenuLink href="/become-a-seller">Sell on UniHub</MenuLink>
              <MenuLink href="/about">About</MenuLink>
              {!actor && <MenuLink href="/sign-up">Create account</MenuLink>}
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}

function IconLink({ href, label, count }: { href: string; label: string; count: number }) {
  return (
    <Link href={href} className="relative hidden px-2 py-2 text-sm font-semibold text-navy hover:underline underline-offset-4 sm:inline-block" aria-label={count ? `${label}, ${count} new` : label}>
      {label}
      {count > 0 && <span className="ml-1 inline-grid min-w-5 place-items-center rounded-xs bg-navy px-1 text-[0.6875rem] font-bold text-ivory tabular" aria-hidden="true">{count > 99 ? '99+' : count}</span>}
    </Link>
  );
}
function MenuLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className="block px-4 py-2 text-[0.9375rem] hover:bg-ivory">{children}</Link>;
}
