import Link from 'next/link';
import { notFound } from 'next/navigation';
import { read } from '@/lib/db';
import { UUID_RE } from '@/lib/action';
import { can } from '@/server/actor';
import { paymentDetail, scopeOf } from '@/server/admin-queries';
import { AdminShell, staff } from '@/components/admin/kit';
import { PaymentPanel } from '@/components/admin/payment-panel';
import { ActionForm, SubmitButton } from '@/components/forms';
import { PageHeader, StatusTag } from '@/components/ui';
import { confirmPaymentAction } from '@/actions/admin';

export default async function PaymentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const actor = await staff(`/admin/payments/${id}`);
  const d = await read({ userId: actor.id }, (db) => paymentDetail(db, scopeOf(actor, 'payment.review'), id));
  if (!d) notFound();
  const p = d.payment;
  const src = p.order_id ? `/admin/orders/${p.order_id}` : `/admin/bookings/${p.booking_id}`;
  return (
    <AdminShell actor={actor} active="/admin/payments">
      <PageHeader eyebrow={`Payment · ${p.short_name}`} title={p.order_ref ?? p.booking_ref} actions={<StatusTag status={p.status} />}>
        {p.business_name} · buyer {p.buyer_email} · <Link className="link" href={src}>Open {p.order_id ? 'order' : 'booking'}</Link>
      </PageHeader>
      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <PaymentPanel d={d} linkSelf={false} />
        {p.status === 'pending' && can(actor, 'payment.review', p.university_id) && (
          <aside className="panel panel-pad h-fit space-y-3">
            <h2 className="text-xl">Reviewer confirmation</h2>
            <p className="notice notice-warn text-sm">Only confirm after you have verified with the seller that the money actually reached them. A screenshot or reference is not proof of settlement. This action is audited.</p>
            <ActionForm action={confirmPaymentAction}>
              <input type="hidden" name="id" value={p.id} />
              <SubmitButton>Confirm payment received</SubmitButton>
            </ActionForm>
          </aside>
        )}
      </div>
    </AdminShell>
  );
}
