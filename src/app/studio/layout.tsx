import { cookies } from 'next/headers';
import { requireActor } from '@/lib/session';
import { read } from '@/lib/db';
import { pickBusiness, needsAttention } from '@/server/studio-queries';
import { BIZ_COOKIE } from '@/components/studio/constants';
import { StudioNavActive } from '@/components/studio/nav-active';

export const metadata = { title: 'Business Studio' };

export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireActor('/studio');
  const biz = pickBusiness(actor, (await cookies()).get(BIZ_COOKIE)?.value);
  if (!biz) return <div className="wrap py-10">{children}</div>;
  const att = await read({ userId: actor.id }, (db) => needsAttention(db, biz.id));
  const nav = [
    { href: '/studio', label: 'Overview', count: att.orders.length + att.bookingsPending.length + att.payments.length + att.refunds.length },
    { href: '/studio/orders', label: 'Orders', count: att.orders.length },
    { href: '/studio/bookings', label: 'Appointments', count: att.bookingsPending.length },
    { href: '/studio/requests', label: 'Requests', count: att.requests.length },
    { href: '/studio/listings', label: 'Listings' },
    { href: '/studio/availability', label: 'Availability' },
    { href: '/studio/customers', label: 'Customers' },
    { href: '/studio/reviews', label: 'Reviews' },
    { href: '/studio/analytics', label: 'Analytics' },
    { href: '/studio/finance', label: 'Earnings & commission' },
    { href: '/studio/profile', label: 'Storefront' },
    { href: '/studio/settings', label: 'Settings' },
  ];
  return (
    <StudioNavActive nav={nav} title="Business Studio" subtitle={<span className="font-semibold text-navy">{biz.name}</span>}>
      {children}
    </StudioNavActive>
  );
}

