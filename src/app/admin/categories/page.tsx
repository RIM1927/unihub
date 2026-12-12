import { read } from '@/lib/db';
import { can } from '@/server/actor';
import { listCategories } from '@/server/admin-queries';
import { AdminShell, PlatformOnly, staff } from '@/components/admin/kit';
import { ActionForm, SubmitButton } from '@/components/forms';
import { PageHeader } from '@/components/ui';
import { upsertCategoryAction } from '@/actions/admin';

const TYPES: [string, string][] = [['product', 'Products'], ['service_appointment', 'Appointments'], ['service_request', 'Requests']];

function CategoryForm({ c }: { c?: Record<string, any> }) {
  const allowed: string[] = c ? (typeof c.allowed_types === 'string' ? c.allowed_types.replace(/[{}]/g, '').split(',') : c.allowed_types) : ['product'];
  const k = c?.id ?? 'new';
  return (
    <ActionForm action={upsertCategoryAction} className="grid gap-3 md:grid-cols-[1fr_1fr_6rem] md:items-end" resetOnSuccess={!c}>
      {c && <input type="hidden" name="id" value={c.id} />}
      <div><label className="label !text-sm" htmlFor={`n-${k}`}>Name</label><input id={`n-${k}`} name="name" className="input" defaultValue={c?.name} required /></div>
      <div><label className="label !text-sm" htmlFor={`s-${k}`}>Slug</label><input id={`s-${k}`} name="slug" className="input" defaultValue={c?.slug} required pattern="[a-z0-9-]+" /></div>
      <div><label className="label !text-sm" htmlFor={`o-${k}`}>Order</label><input id={`o-${k}`} name="sortOrder" type="number" className="input" defaultValue={c?.sort_order ?? 0} /></div>
      <div className="md:col-span-3"><label className="label !text-sm" htmlFor={`d-${k}`}>Description</label><input id={`d-${k}`} name="description" className="input" defaultValue={c?.description ?? ''} /></div>
      <fieldset className="flex flex-wrap gap-4 md:col-span-2">
        <legend className="label !text-sm">Allowed listing types</legend>
        {TYPES.map(([t, l]) => <label key={t} className="flex items-center gap-2 text-sm"><input type="checkbox" name={`type_${t}`} defaultChecked={allowed.includes(t)} className="check" /> {l}</label>)}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isActive" defaultChecked={c ? c.is_active : true} className="check" /> Active</label>
      </fieldset>
      <SubmitButton className="btn btn-secondary btn-sm">{c ? 'Save' : 'Create'}</SubmitButton>
    </ActionForm>
  );
}

export default async function Categories() {
  const actor = await staff('/admin/categories');
  if (!can(actor, 'category.manage', null)) return <AdminShell actor={actor} active="/admin/categories"><PageHeader title="Categories" /><PlatformOnly /></AdminShell>;
  const cats = await read({ userId: actor.id }, (db) => listCategories(db));
  return (
    <AdminShell actor={actor} active="/admin/categories">
      <PageHeader eyebrow="Marketplace" title="Categories">Categories decide which listing types sellers can create. Deactivating hides the category from new listings; existing listings remain.</PageHeader>
      <ul className="space-y-4">
        {cats.map((c) => (
          <li key={c.id} className="panel panel-pad">
            <p className="mb-3 text-sm text-muted">{c.listings} listing(s)</p>
            <CategoryForm c={c} />
          </li>
        ))}
      </ul>
      <section className="mt-10 panel panel-pad" aria-labelledby="new-cat">
        <h2 id="new-cat" className="mb-3 text-xl">New category</h2>
        <CategoryForm />
      </section>
    </AdminShell>
  );
}
