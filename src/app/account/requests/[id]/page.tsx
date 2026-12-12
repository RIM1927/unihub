import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireActor } from '@/lib/session';
import { read } from '@/lib/db';
import { formatDate, formatDateTime } from '@/lib/time';
import { formatRM } from '@/lib/money';
import { KeyValue, PageHeader, StatusTag } from '@/components/ui';
import { ActionForm, SubmitButton } from '@/components/forms';
import { acceptQuoteAction, startConversation, withdrawRequestAction } from '@/actions/buyer';

export const metadata = { title: 'Request' };

export default async function RequestDetail({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor('/account/requests');
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await read({ userId: actor.id }, async (db) => {
    const r = (await db.query(`select sr.*, l.title, b.name as business_name, b.offers_pickup, b.offers_delivery, b.delivery_fee_sen, b.accepts_cash, b.accepts_duitnow, (b.duitnow_qr_media_id is not null) as has_qr
                                 from app.service_requests sr join app.listings l on l.id=sr.listing_id join app.seller_businesses b on b.id=sr.business_id where sr.id=$1 and sr.buyer_id=$2`, [id, actor.id])).rows[0];
    if (!r) return null;
    return { r, pickup: (await db.query(`select id, label from app.business_pickup_points where business_id=$1 and is_active`, [r.business_id])).rows,
      order: (await db.query(`select id, public_ref from app.orders where service_request_id=$1`, [id])).rows[0] };
  });
  if (!d) notFound();
  const { r, pickup, order } = d;
  const pay = [r.accepts_cash && ['cash', 'Cash'], r.accepts_duitnow && r.has_qr && ['duitnow_qr_direct', 'DuitNow QR (seller’s own)']].filter(Boolean) as [string, string][];
  return (
    <>
      <PageHeader eyebrow={`Request ${r.public_ref}`} title={r.title} actions={<StatusTag status={r.status} />}>{r.business_name}</PageHeader>
      <div className="grid gap-10 xl:grid-cols-[1.2fr_1fr]">
        <div className="space-y-8">
          <KeyValue items={[['Sent', formatDateTime(r.created_at)], ['Needed by', r.needed_by ? formatDate(`${r.needed_by}T12:00:00+08:00`) : 'No date'], ['Your request', <span key="d" className="whitespace-pre-line font-normal">{r.details}</span>]]} />
          {r.quote_sen && (
            <section className="border-t-2 border-navy pt-4"><p className="eyebrow">Seller’s quote</p><p className="mt-1 font-display text-4xl text-navy tabular">{formatRM(r.quote_sen)}</p>{r.quote_note && <p className="mt-2">{r.quote_note}</p>}</section>
          )}
          {order && <p className="notice notice-ok">Quote accepted — this is now order <Link className="link font-semibold" href={`/account/orders/${order.id}`}>{order.public_ref}</Link>.</p>}
          {r.status === 'quoted' && (
            <ActionForm action={acceptQuoteAction} className="panel panel-pad space-y-4">
              <input type="hidden" name="requestId" value={r.id} />
              <p className="font-semibold">Accept the quote and place the order</p>
              <fieldset><legend className="label">Fulfilment</legend>
                {r.offers_pickup && pickup.length > 0 && <div className="mb-2"><label className="flex items-center gap-2"><input type="radio" name="fulfilment" value="campus_pickup" defaultChecked className="check" />Pickup</label>
                  <select name="pickupPointId" className="input mt-2" aria-label="Pickup point">{pickup.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></div>}
                {r.offers_delivery && <div><label className="flex items-center gap-2"><input type="radio" name="fulfilment" value="seller_delivery" defaultChecked={!r.offers_pickup} className="check" />Delivery ({r.delivery_fee_sen ? formatRM(r.delivery_fee_sen) : 'free'})</label>
                  <input name="deliveryLocation" className="input mt-2" placeholder="Where on campus" aria-label="Delivery location" /></div>}
              </fieldset>
              <fieldset><legend className="label">Payment</legend>{pay.map(([v, l], i) => <label key={v} className="flex items-center gap-2"><input type="radio" name="paymentMethod" value={v} defaultChecked={i === 0} className="check" />{l}</label>)}</fieldset>
              <SubmitButton className="btn btn-primary">Accept quote</SubmitButton>
            </ActionForm>
          )}
        </div>
        <aside className="space-y-4">
          <form action={startConversation}><input type="hidden" name="businessId" value={r.business_id} /><input type="hidden" name="requestId" value={r.id} /><button className="btn btn-secondary w-full">Message the seller</button></form>
          {['open', 'quoted'].includes(r.status) && (
            <ActionForm action={withdrawRequestAction}><input type="hidden" name="requestId" value={r.id} /><SubmitButton className="btn btn-danger btn-sm">Withdraw request</SubmitButton></ActionForm>
          )}
        </aside>
      </div>
    </>
  );
}
