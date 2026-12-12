import { requireActor } from '@/lib/session';
import { read } from '@/lib/db';
import { Shell } from '@/components/shell';
import { AccountNavActive } from './nav-active';

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireActor('/account');
  const c = await read({ userId: actor.id }, async (db) => (await db.query(
    `select (select count(*)::int from app.orders where buyer_id=$1 and status in ('pending_acceptance','accepted','preparing','ready_for_pickup','out_for_delivery')) as orders,
            (select count(*)::int from app.bookings where buyer_id=$1 and status in ('pending_approval','confirmed') and starts_at > now()) as bookings,
            (select count(*)::int from app.service_requests where buyer_id=$1 and status='quoted') as quotes`, [actor.id])).rows[0]);
  const nav = [
    { href: '/account', label: 'Overview' },
    { href: '/account/orders', label: 'Orders', count: c.orders },
    { href: '/account/bookings', label: 'Appointments', count: c.bookings },
    { href: '/account/requests', label: 'Requests & quotes', count: c.quotes },
    { href: '/messages', label: 'Messages' },
    { href: '/notifications', label: 'Notifications' },
    { href: '/account/favourites', label: 'Saved' },
    { href: '/account/payments', label: 'Payment history' },
    { href: '/account/reviews', label: 'Reviews' },
    { href: '/account/verification', label: 'Student verification' },
    { href: '/account/support', label: 'Support' },
    { href: '/account/settings', label: 'Settings' },
    { href: '/account/security', label: 'Security' },
  ];
  return <AccountNavActive nav={nav} title="My account" subtitle={actor.displayName}>{children}</AccountNavActive>;
}
