import Link from 'next/link';
import { notFound } from 'next/navigation';
import { studio } from '@/components/studio/context';
import { read } from '@/lib/db';
import { categoriesFor, listingEdit } from '@/server/studio-queries';
import { PageHeader, Price, StatusTag, EmptyState } from '@/components/ui';
import { ActionForm, ActionButton, SubmitButton } from '@/components/forms';
import { NoBusiness } from '@/components/studio/parts';
import { ServiceFields } from '@/components/studio/listing-fields';
import { MediaImage } from '@/components/media';
import { senToDecimal } from '@/lib/money';
import { formatDateTime } from '@/lib/time';
import {
  addVariantAction, adjustStockAction, listingStatusAction, removeListingMediaAction, updateListingAction, updateVariantAction, uploadListingMediaAction,
} from '@/actions/studio';

export const metadata = { title: 'Edit listing' };

export default async function EditListing({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> }) {
  const { id } = await params;
  const { created } = await searchParams;
  const { actor, biz } = await studio(`/studio/listings/${id}`);
  if (!biz) return <NoBusiness />;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const data = await read({ userId: actor.id }, async (db) => {
    const d = await listingEdit(db, id);
    return d.l && actor.businesses.some((b) => b.id === d.l.business_id) ? { ...d, cats: await categoriesFor(db) } : null;
  });
  if (!data) notFound();
  const { l, variants, media, adjustments, cats } = data;
  const allowed = cats.filter((c) => c.allowed_types.includes(l.type));
  const publicHref = `/campus/${biz.university_slug}/${biz.slug}/${l.slug}`;

  return (
    <div className="space-y-10">
      <PageHeader eyebrow="Catalogue" title={l.title}
        actions={<>
          {l.status === 'active' && <Link className="btn btn-secondary btn-sm" href={publicHref}>View live</Link>}
          {l.status === 'active' && <ActionButton action={listingStatusAction} fields={{ listingId: l.id, status: 'paused' }} label="Pause" className="btn btn-secondary btn-sm" />}
          {(l.status === 'draft' || l.status === 'paused') && <ActionButton action={listingStatusAction} fields={{ listingId: l.id, status: 'active' }} label="Publish" className="btn btn-primary btn-sm" />}
        </>}>
        <StatusTag status={l.status} />
      </PageHeader>
      {created && <p className="notice notice-ok">Listing created as a draft. Add photos, check the details, then publish.</p>}
      {l.status === 'removed' && <p className="notice notice-danger">Removed by a moderator: {l.removed_reason}. It cannot be republished.</p>}
      {biz.status !== 'approved' && <p className="notice notice-warn">Your business is {biz.status}. Listings can be published once it is approved.</p>}

      <section className="panel panel-pad" aria-labelledby="det">
        <h2 id="det" className="mb-5 text-xl">Details</h2>
        <ActionForm action={updateListingAction}>
          <input type="hidden" name="listingId" value={l.id} />
          <input type="hidden" name="type" value={l.type} />
          <div><label className="label" htmlFor="title">Title</label><input id="title" name="title" className="input" defaultValue={l.title} required minLength={3} maxLength={120} /></div>
          <div><label className="label" htmlFor="description">Description</label><textarea id="description" name="description" className="input" defaultValue={l.description} maxLength={5000} /></div>
          <div><label className="label" htmlFor="categoryId">Category</label>
            <select id="categoryId" name="categoryId" className="input" defaultValue={l.category_id}>{allowed.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          {l.type !== 'product' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label className="label" htmlFor="price">{l.type === 'service_request' ? 'Starting price (RM, optional)' : 'Price (RM)'}</label>
                <input id="price" name="price" className="input" inputMode="decimal" defaultValue={l.base_price_sen === null ? '' : senToDecimal(l.base_price_sen)} required={l.type === 'service_appointment'} /></div>
              <div><label className="label" htmlFor="priceNote">Price note</label><input id="priceNote" name="priceNote" className="input" maxLength={80} defaultValue={l.price_note ?? ''} /></div>
            </div>
          )}
          {l.type === 'product' && <input type="hidden" name="priceNote" value={l.price_note ?? ''} />}
          {l.type === 'service_appointment' && <ServiceFields s={l} />}
          <SubmitButton>Save</SubmitButton>
        </ActionForm>
      </section>

      {l.type === 'product' && (
        <section className="panel panel-pad" aria-labelledby="var">
          <h2 id="var" className="mb-4 text-xl">Options, prices and stock</h2>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Option</th><th>Price</th><th className="text-right">In stock</th><th>Adjust stock</th></tr></thead>
              <tbody>
                {variants.map((v) => (
                  <tr key={v.id}>
                    <td className="font-semibold">{v.name}{!v.is_active && <span className="ml-2 tag tag-neutral">Hidden</span>}</td>
                    <td>
                      <ActionForm action={updateVariantAction} className="flex flex-wrap items-center gap-2">
                        <input type="hidden" name="variantId" value={v.id} />
                        <label className="sr-only" htmlFor={`p-${v.id}`}>Price for {v.name}</label>
                        <input id={`p-${v.id}`} name="price" className="input !w-24" inputMode="decimal" defaultValue={senToDecimal(v.price_sen)} />
                        <label className="flex items-center gap-1 text-sm"><input type="checkbox" className="check" name="isActive" defaultChecked={v.is_active} /> Shown</label>
                        <SubmitButton className="btn btn-secondary btn-sm">Save</SubmitButton>
                      </ActionForm>
                    </td>
                    <td className={`text-right tabular font-semibold ${v.on_hand === 0 ? 'text-danger' : ''}`}>{v.on_hand}</td>
                    <td>
                      <ActionForm action={adjustStockAction} className="flex flex-wrap items-center gap-2">
                        <input type="hidden" name="variantId" value={v.id} />
                        <label className="sr-only" htmlFor={`d-${v.id}`}>Change for {v.name}</label>
                        <input id={`d-${v.id}`} name="delta" type="number" className="input !w-20" placeholder="+10" required />
                        <label className="sr-only" htmlFor={`r-${v.id}`}>Reason</label>
                        <select id={`r-${v.id}`} name="reason" className="input !w-32"><option value="restock">Restock</option><option value="correction">Correction</option></select>
                        <SubmitButton className="btn btn-secondary btn-sm">Apply</SubmitButton>
                      </ActionForm>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ActionForm action={addVariantAction} className="mt-5 grid gap-2 border-t border-line pt-4 sm:grid-cols-[1fr_8rem_7rem_auto] sm:items-end" resetOnSuccess>
            <input type="hidden" name="listingId" value={l.id} />
            <div><label className="label" htmlFor="nv-n">New option</label><input id="nv-n" name="name" className="input" required maxLength={60} /></div>
            <div><label className="label" htmlFor="nv-p">Price (RM)</label><input id="nv-p" name="price" className="input" inputMode="decimal" required /></div>
            <div><label className="label" htmlFor="nv-s">Stock</label><input id="nv-s" name="stock" type="number" min={0} className="input" defaultValue={0} /></div>
            <SubmitButton className="btn btn-secondary">Add option</SubmitButton>
          </ActionForm>
          {adjustments.length > 0 && (
            <details className="mt-5">
              <summary className="cursor-pointer text-sm font-semibold text-navy">Stock history</summary>
              <table className="table mt-2">
                <thead><tr><th>When</th><th>Option</th><th className="text-right">Change</th><th>Reason</th></tr></thead>
                <tbody>{adjustments.map((a, i) => (
                  <tr key={i}><td>{formatDateTime(a.created_at)}</td><td>{a.variant_name}</td><td className="text-right tabular">{a.delta > 0 ? `+${a.delta}` : a.delta}</td><td>{a.reason.replace(/_/g, ' ')}{a.order_ref ? ` · ${a.order_ref}` : ''}</td></tr>
                ))}</tbody>
              </table>
            </details>
          )}
        </section>
      )}

      <section className="panel panel-pad" aria-labelledby="med">
        <h2 id="med" className="mb-1 text-xl">Photos and video</h2>
        <p className="mb-4 text-sm text-muted">Up to 8. Use photos of your actual product or work. Images are resized and stripped of location data; videos must be MP4 or WebM under 40 MB.</p>
        {media.length === 0 ? <EmptyState title="No photos yet">Listings with a real photo are easier to trust.</EmptyState> : (
          <ul className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {media.map((m) => (
              <li key={m.id} className="border border-line">
                {m.mime_type.startsWith('image/') ? <MediaImage id={m.id} alt={m.alt_text ?? l.title} className="aspect-square w-full object-cover" />
                  : <video src={`/media/${m.id}`} controls muted preload="metadata" className="aspect-square w-full bg-navy object-cover" aria-label={m.alt_text ?? 'Listing video'} />}
                <div className="p-2"><ActionButton action={removeListingMediaAction} fields={{ listingId: l.id, mediaId: m.id }} label="Remove" className="btn btn-quiet" /></div>
              </li>
            ))}
          </ul>
        )}
        <ActionForm action={uploadListingMediaAction} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end" resetOnSuccess>
          <input type="hidden" name="listingId" value={l.id} />
          <div><label className="label" htmlFor="file">File</label><input id="file" type="file" name="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" className="block text-sm" required /></div>
          <div><label className="label" htmlFor="alt">Describe it</label><input id="alt" name="alt" className="input" maxLength={200} placeholder="e.g. Box of six brownies, top view" /></div>
          <SubmitButton className="btn btn-secondary">Upload</SubmitButton>
        </ActionForm>
      </section>

      {l.type !== 'product' && l.base_price_sen !== null && <p className="text-sm text-muted">Listed at <Price sen={l.base_price_sen} />.</p>}
    </div>
  );
}
