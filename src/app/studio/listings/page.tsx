import Link from 'next/link';
import { studio } from '@/components/studio/context';
import { read } from '@/lib/db';
import { listingsOf } from '@/server/studio-queries';
import { EmptyState, PageHeader, Price, StatusTag } from '@/components/ui';
import { ActionButton } from '@/components/forms';
import { NoBusiness } from '@/components/studio/parts';
import { listingStatusAction } from '@/actions/studio';

export const metadata = { title: 'Listings' };
const TYPE: Record<string, string> = { product: 'Product', service_appointment: 'Appointment', service_request: 'On request' };

export default async function ListingsPage() {
  const { actor, biz } = await studio('/studio/listings');
  if (!biz) return <NoBusiness />;
  const rows = await read({ userId: actor.id }, (db) => listingsOf(db, biz.id));
  return (
    <div>
      <PageHeader eyebrow="Catalogue" title="Listings" actions={<Link className="btn btn-primary btn-sm" href="/studio/listings/new">New listing</Link>}>
        Products, appointment services and request-based services. Listings go live once your business is approved.
      </PageHeader>
      {rows.length === 0 ? (
        <EmptyState title="No listings yet" action={<Link className="btn btn-primary" href="/studio/listings/new">Create your first listing</Link>}>Add something you sell or a service people can book.</EmptyState>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Listing</th><th>Type</th><th>Status</th><th className="text-right">Price</th><th className="text-right">Stock</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {rows.map((l) => (
                <tr key={l.id}>
                  <td><Link className="link font-semibold" href={`/studio/listings/${l.id}`}>{l.title}</Link><div className="text-sm text-muted">{l.category_name}{l.rating_count ? ` · ${l.rating_count} reviews` : ''}</div>
                    {l.status === 'removed' && <div className="text-sm text-danger">Removed by moderator: {l.removed_reason}</div>}</td>
                  <td>{TYPE[l.type]}</td>
                  <td><StatusTag status={l.status} /></td>
                  <td className="text-right">{l.type === 'service_request' && l.base_price_sen === null ? <span className="text-muted">{l.price_note ?? 'Quoted'}</span> : <Price sen={l.base_price_sen} />}</td>
                  <td className="text-right tabular">{l.type === 'product' ? (l.stock === 0 ? <span className="font-semibold text-danger">0</span> : l.stock) : '—'}</td>
                  <td className="text-right">
                    {l.status === 'active' && <ActionButton action={listingStatusAction} fields={{ listingId: l.id, status: 'paused' }} label="Pause" className="btn btn-secondary btn-sm" />}
                    {(l.status === 'paused' || l.status === 'draft') && <ActionButton action={listingStatusAction} fields={{ listingId: l.id, status: 'active' }} label="Publish" className="btn btn-primary btn-sm" />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
