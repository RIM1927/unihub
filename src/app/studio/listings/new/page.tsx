import Link from 'next/link';
import { studio } from '@/components/studio/context';
import { read } from '@/lib/db';
import { categoriesFor } from '@/server/studio-queries';
import { PageHeader } from '@/components/ui';
import { ActionForm, SubmitButton } from '@/components/forms';
import { NoBusiness } from '@/components/studio/parts';
import { ServiceFields } from '@/components/studio/listing-fields';
import { createListingAction } from '@/actions/studio';

export const metadata = { title: 'New listing' };

const TYPES = [
  { key: 'product', label: 'Product', text: 'Physical items with options and stock: food, crafts, clothing.' },
  { key: 'service_appointment', label: 'Appointment service', text: 'Bookable time slots: nails, haircuts, tutoring sessions.' },
  { key: 'service_request', label: 'Request & quote', text: 'Custom work you price per job: cakes, design, errands.' },
] as const;

export default async function NewListing({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type: t } = await searchParams;
  const type = TYPES.find((x) => x.key === t)?.key ?? 'product';
  const { actor, biz } = await studio('/studio/listings/new');
  if (!biz) return <NoBusiness />;
  const cats = (await read({ userId: actor.id }, (db) => categoriesFor(db))).filter((c) => c.allowed_types.includes(type));
  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow="Catalogue" title="New listing" />
      <nav aria-label="Listing type" className="mb-8 grid gap-3 sm:grid-cols-3">
        {TYPES.map((x) => (
          <Link key={x.key} href={`/studio/listings/new?type=${x.key}`} aria-current={x.key === type ? 'true' : undefined}
            className={`border p-4 ${x.key === type ? 'border-navy bg-white shadow-[inset_0_-3px_0_#101D42]' : 'border-line hover:border-line-strong'}`}>
            <span className="font-display text-lg text-navy">{x.label}</span>
            <span className="mt-1 block text-sm text-muted">{x.text}</span>
          </Link>
        ))}
      </nav>
      <section className="panel panel-pad">
        <ActionForm action={createListingAction}>
          <input type="hidden" name="businessId" value={biz.id} />
          <input type="hidden" name="type" value={type} />
          <div><label className="label" htmlFor="title">Title</label><input id="title" name="title" className="input" required minLength={3} maxLength={120} /></div>
          <div><label className="label" htmlFor="description">Description</label><textarea id="description" name="description" className="input" maxLength={5000} aria-describedby="d-h" />
            <p className="hint" id="d-h">Include ingredients and allergens for food, what’s included, and anything a buyer should know.</p></div>
          <div><label className="label" htmlFor="categoryId">Category</label>
            <select id="categoryId" name="categoryId" className="input" required defaultValue={biz.primary_category_id && cats.some((c) => c.id === biz.primary_category_id) ? biz.primary_category_id : ''}>
              <option value="" disabled>Choose…</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select></div>

          {type === 'product' && (
            <fieldset className="border-t border-line pt-4">
              <legend className="label">Options, prices and stock</legend>
              <p className="hint mb-3">At least one option. Leave unused rows empty.</p>
              <div className="space-y-3">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div key={i} className="grid grid-cols-[1fr_7rem_6rem] gap-2">
                    <div><label className="sr-only" htmlFor={`v-${i}-name`}>Option {i + 1} name</label><input id={`v-${i}-name`} name={`v-${i}-name`} className="input" placeholder={i === 0 ? 'e.g. Box of 6' : `Option ${i + 1}`} required={i === 0} maxLength={60} /></div>
                    <div><label className="sr-only" htmlFor={`v-${i}-price`}>Option {i + 1} price in RM</label><input id={`v-${i}-price`} name={`v-${i}-price`} className="input" inputMode="decimal" placeholder="RM" required={i === 0} /></div>
                    <div><label className="sr-only" htmlFor={`v-${i}-stock`}>Option {i + 1} stock</label><input id={`v-${i}-stock`} name={`v-${i}-stock`} type="number" min={0} max={10000} className="input" placeholder="Stock" /></div>
                  </div>
                ))}
              </div>
            </fieldset>
          )}
          {type === 'service_appointment' && (
            <>
              <div className="max-w-xs"><label className="label" htmlFor="price">Price (RM)</label><input id="price" name="price" className="input" inputMode="decimal" required /></div>
              <ServiceFields />
              <p className="notice text-sm">Buyers can only book within your working hours. Set them on the Availability page.</p>
            </>
          )}
          {type === 'service_request' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label className="label" htmlFor="price">Starting price (RM, optional)</label><input id="price" name="price" className="input" inputMode="decimal" /></div>
              <div><label className="label" htmlFor="priceNote">Price note</label><input id="priceNote" name="priceNote" className="input" maxLength={80} placeholder="e.g. From RM 60, quoted per order" /></div>
            </div>
          )}
          <p className="hint">New listings start as drafts. Publish from the listing page once your business is approved.</p>
          <SubmitButton>Create listing</SubmitButton>
        </ActionForm>
      </section>
    </div>
  );
}
