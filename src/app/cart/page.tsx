import Link from 'next/link';
import { randomUUID } from 'node:crypto';
import { requireActor } from '@/lib/session';
import { read, q } from '@/lib/db';
import { getCarts } from '@/server/orders';
import { formatRM } from '@/lib/money';
import { ActionForm, SubmitButton } from '@/components/forms';
import { checkoutAction, setQuantityAction } from '@/actions/buyer';
import { EmptyState, PageHeader, Price } from '@/components/ui';

export const metadata = { title: 'Cart' };

export default async function Cart() {
  const actor = await requireActor('/cart');
  const carts = await read({ userId: actor.id }, (db) => getCarts(db, actor.id));
  return (
    <div className="wrap py-10">
      <PageHeader eyebrow="Cart" title="Your cart">Each seller is checked out separately: you pay each seller directly.</PageHeader>
      {!carts.length && <EmptyState title="Your cart is empty" action={<Link href="/marketplace" className="btn btn-primary">Browse the marketplace</Link>}>Products you add from any seller on your campus show up here.</EmptyState>}
      <div className="space-y-16">
        {await Promise.all(carts.map(async (c) => {
          const b = c.business as Record<string, any>;
          const pickup = (await q(`select id, label from app.business_pickup_points where business_id=$1 and is_active order by label`, [b.business_id])).rows;
          const blocked = c.lines.some((l) => !l.available || (l.quantity as number) > (l.on_hand as number));
          const payOptions = [b.accepts_cash && ['cash', 'Cash to the seller at pickup or delivery'], b.accepts_duitnow && b.has_qr && ['duitnow_qr_direct', 'DuitNow QR — scan the seller’s own QR after ordering']].filter(Boolean) as [string, string][];
          return (
            <section key={c.cartId} aria-labelledby={`c-${c.cartId}`} className="grid gap-10 lg:grid-cols-[1.4fr_1fr]">
              <div>
                <h2 id={`c-${c.cartId}`} className="rule-top pt-3 text-2xl"><Link href={`/campus/${b.university_slug}/${b.business_slug}`} className="hover:underline underline-offset-4">{b.business_name}</Link></h2>
                <div className="table-wrap mt-4">
                  <table className="table">
                    <thead><tr><th>Item</th><th>Price</th><th>Qty</th><th className="text-right">Total</th></tr></thead>
                    <tbody>
                      {c.lines.map((l) => (
                        <tr key={String(l.variant_id)}>
                          <td><Link href={`/campus/${b.university_slug}/${b.business_slug}/${l.listing_slug}`} className="font-semibold hover:underline">{String(l.title)}</Link><div className="text-sm text-muted">{String(l.variant_name)}</div>
                            {!l.available ? <div className="field-error">No longer available — remove it</div> : null}
                            {l.available && (l.quantity as number) > (l.on_hand as number) ? <div className="field-error">Only {String(l.on_hand)} left</div> : null}</td>
                          <td><Price sen={l.price_sen as number} /></td>
                          <td>
                            <ActionForm action={setQuantityAction} className="flex items-center gap-2">
                              <input type="hidden" name="variantId" value={String(l.variant_id)} />
                              <label className="sr-only" htmlFor={`q-${l.variant_id}`}>Quantity</label>
                              <input id={`q-${l.variant_id}`} name="quantity" type="number" min={0} max={20} defaultValue={l.quantity as number} className="input !w-20 !min-h-9" />
                              <SubmitButton className="btn btn-quiet btn-sm">Update</SubmitButton>
                            </ActionForm>
                          </td>
                          <td className="text-right"><Price sen={l.lineTotalSen as number} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="hint mt-2">Set quantity to 0 to remove an item.</p>
              </div>
              <ActionForm action={checkoutAction} className="panel panel-pad space-y-5 self-start">
                <input type="hidden" name="businessId" value={b.business_id} />
                <input type="hidden" name="idempotencyKey" value={randomUUID().replace(/-/g, '')} />
                <fieldset>
                  <legend className="label">Fulfilment</legend>
                  <div className="space-y-3 text-[0.9375rem]">
                    {b.offers_pickup && pickup.length > 0 && (
                      <div>
                        <label className="flex items-center gap-2"><input type="radio" name="fulfilment" value="campus_pickup" defaultChecked className="check" /> Campus pickup</label>
                        <label className="sr-only" htmlFor={`pp-${c.cartId}`}>Pickup point</label>
                        <select id={`pp-${c.cartId}`} name="pickupPointId" className="input mt-2">{pickup.map((pp) => <option key={pp.id} value={pp.id}>{pp.label}</option>)}</select>
                      </div>
                    )}
                    {b.offers_delivery && (
                      <div>
                        <label className="flex items-center gap-2"><input type="radio" name="fulfilment" value="seller_delivery" defaultChecked={!b.offers_pickup} className="check" /> Seller delivery ({b.delivery_fee_sen ? formatRM(b.delivery_fee_sen) : 'free'})</label>
                        <label className="sr-only" htmlFor={`dl-${c.cartId}`}>Delivery location on campus</label>
                        <input id={`dl-${c.cartId}`} name="deliveryLocation" className="input mt-2" placeholder="Hostel block and room, faculty, etc." maxLength={200} />
                      </div>
                    )}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="label">Payment</legend>
                  {payOptions.length ? payOptions.map(([v, l], i) => <label key={v} className="mb-1.5 flex items-start gap-2 text-[0.9375rem]"><input type="radio" name="paymentMethod" value={v} defaultChecked={i === 0} className="check mt-1" />{l}</label>)
                    : <p className="notice notice-warn">This seller has no payment method set up.</p>}
                </fieldset>
                <div><label className="label" htmlFor={`n-${c.cartId}`}>Note (optional)</label><textarea id={`n-${c.cartId}`} name="note" maxLength={500} className="input !min-h-20" /></div>
                <div className="flex items-baseline justify-between border-t-2 border-navy pt-4">
                  <span className="font-semibold">Items subtotal</span><Price sen={c.subtotalSen} className="font-display text-2xl font-semibold text-navy" />
                </div>
                <p className="hint -mt-3">If you choose delivery, the seller’s delivery fee is added to the order total. Totals are calculated by UniHub from the seller’s current prices.</p>
                <SubmitButton className="btn btn-primary w-full" pendingText="Placing order…">{blocked || !payOptions.length ? 'Fix items above to continue' : 'Place order'}</SubmitButton>
              </ActionForm>
            </section>
          );
        }))}
      </div>
    </div>
  );
}
