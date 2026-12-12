import { notFound } from 'next/navigation';
import { read } from '@/lib/db';
import { UUID_RE } from '@/lib/action';
import { orderDetail, scopeOf } from '@/server/admin-queries';
import { AdminShell, staff, Timeline, when } from '@/components/admin/kit';
import { PaymentPanel } from '@/components/admin/payment-panel';
import { KeyValue, PageHeader, Price, StatusTag } from '@/components/ui';

export default async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const actor = await staff(`/admin/orders/${id}`);
  const d = await read({ userId: actor.id }, (db) => orderDetail(db, scopeOf(actor, 'order.oversee'), id));
  if (!d) notFound();
  const o = d.order;
  return (
    <AdminShell actor={actor} active="/admin/orders">
      <PageHeader eyebrow={`Order · ${o.short_name}`} title={o.public_ref} actions={<StatusTag status={o.status} />}>Read-only oversight view.</PageHeader>
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="panel panel-pad space-y-5">
          <KeyValue items={[
            ['Business', o.business_name], ['Buyer', o.buyer_email], ['Placed', when(o.placed_at)], ['Accept by', when(o.accept_by)],
            ['Fulfilment', o.fulfilment === 'campus_pickup' ? `Pickup · ${o.pickup_label ?? '—'}` : `Delivery · ${o.location_text ?? '—'}`],
            ['Subtotal', <Price key="s" sen={o.subtotal_sen} />], ['Delivery fee', <Price key="d" sen={o.delivery_fee_sen} />], ['Total', <Price key="t" sen={o.total_sen} />],
            ['Commission snapshot', o.commission_rate_bps === null ? 'No policy applied' : `${o.commission_rate_bps / 100}%`],
          ]} />
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Item</th><th>Unit</th><th>Qty</th><th>Line</th></tr></thead>
              <tbody>{d.items.map((i, n) => (
                <tr key={n}><td>{i.title_snapshot}{i.variant_snapshot && <span className="text-muted"> · {i.variant_snapshot}</span>}</td><td><Price sen={i.unit_price_sen} /></td><td>{i.quantity}</td><td><Price sen={i.line_total_sen} /></td></tr>
              ))}</tbody>
            </table>
          </div>
          {o.buyer_note && <p className="text-sm">Buyer note: {o.buyer_note}</p>}
          <div>
            <h2 className="mb-2 text-lg">Status history</h2>
            <Timeline items={d.events.map((e) => ({ at: e.created_at, title: `${e.from_status ?? 'created'} → ${e.to_status}`, detail: e.reason, who: e.email ? `${e.actor_role} · ${e.email}` : e.actor_role }))} />
          </div>
        </section>
        {d.payment && <PaymentPanel d={d.payment} />}
      </div>
    </AdminShell>
  );
}
