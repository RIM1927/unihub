import { notFound } from 'next/navigation';
import { read } from '@/lib/db';
import { UUID_RE } from '@/lib/action';
import { bookingDetail, scopeOf } from '@/server/admin-queries';
import { AdminShell, staff, Timeline, when } from '@/components/admin/kit';
import { PaymentPanel } from '@/components/admin/payment-panel';
import { KeyValue, PageHeader, Price, StatusTag } from '@/components/ui';

export default async function BookingDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const actor = await staff(`/admin/bookings/${id}`);
  const d = await read({ userId: actor.id }, (db) => bookingDetail(db, scopeOf(actor, 'order.oversee'), id));
  if (!d) notFound();
  const k = d.booking;
  return (
    <AdminShell actor={actor} active="/admin/bookings">
      <PageHeader eyebrow={`Booking · ${k.short_name}`} title={k.public_ref} actions={<StatusTag status={k.status} />}>Read-only oversight view.</PageHeader>
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="panel panel-pad space-y-5">
          <KeyValue items={[
            ['Service', k.title], ['Business', k.business_name], ['Buyer', k.buyer_email],
            ['Starts', when(k.starts_at)], ['Ends', when(k.ends_at)], ['Price', <Price key="p" sen={k.price_sen} />],
            ['Rescheduled', `${k.reschedule_count} time(s)`], ['Commission snapshot', k.commission_rate_bps === null ? 'No policy applied' : `${k.commission_rate_bps / 100}%`],
          ]} />
          {k.buyer_note && <p className="text-sm">Buyer note: {k.buyer_note}</p>}
          <div>
            <h2 className="mb-2 text-lg">History</h2>
            <Timeline items={d.events.map((e) => ({
              at: e.created_at,
              title: e.new_starts_at && e.old_starts_at ? `Rescheduled to ${when(e.new_starts_at)}` : `${e.from_status ?? 'created'} → ${e.to_status}`,
              detail: e.reason, who: e.email ? `${e.actor_role} · ${e.email}` : e.actor_role,
            }))} />
          </div>
        </section>
        {d.payment && <PaymentPanel d={d.payment} />}
      </div>
    </AdminShell>
  );
}
