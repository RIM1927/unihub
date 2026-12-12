import { studio } from '@/components/studio/context';
import { read } from '@/lib/db';
import { categoriesFor, pickupPoints } from '@/server/studio-queries';
import { PageHeader } from '@/components/ui';
import { ActionForm, ActionButton, SubmitButton } from '@/components/forms';
import { BusinessFields, NoBusiness } from '@/components/studio/parts';
import { MediaImage } from '@/components/media';
import { addPickupAction, removePickupAction, updateBusinessAction, uploadBusinessMediaAction } from '@/actions/studio';

export const metadata = { title: 'Storefront' };

export default async function ProfilePage() {
  const { actor, biz } = await studio('/studio/profile');
  if (!biz) return <NoBusiness />;
  const [categories, pickup] = await read({ userId: actor.id }, async (db) => [await categoriesFor(db), await pickupPoints(db, biz.id)] as const);
  return (
    <div className="space-y-10">
      <PageHeader eyebrow="Storefront" title="How buyers see you">Your name, description and photos appear on your storefront and every listing.</PageHeader>

      <section className="panel panel-pad" aria-labelledby="det">
        <h2 id="det" className="mb-5 text-xl">Business details</h2>
        <ActionForm action={updateBusinessAction}>
          <input type="hidden" name="businessId" value={biz.id} />
          <BusinessFields b={biz} categories={categories} />
          <SubmitButton>Save details</SubmitButton>
        </ActionForm>
      </section>

      <section className="grid gap-6 md:grid-cols-2" aria-label="Images">
        {(['logo', 'cover'] as const).map((field) => {
          const id = field === 'logo' ? biz.logo_media_id : biz.cover_media_id;
          return (
            <div key={field} className="panel panel-pad">
              <h2 className="mb-3 text-xl">{field === 'logo' ? 'Logo' : 'Cover photo'}</h2>
              <div className={`mb-4 overflow-hidden border border-line bg-steel ${field === 'logo' ? 'aspect-square w-28' : 'aspect-[16/7]'}`}>
                {id ? <MediaImage id={id} alt={`${biz.name} ${field}`} className="h-full w-full object-cover" /> : <p className="p-3 text-sm text-muted">No image yet</p>}
              </div>
              <ActionForm action={uploadBusinessMediaAction} className="space-y-3">
                <input type="hidden" name="businessId" value={biz.id} />
                <input type="hidden" name="field" value={field} />
                <div><label className="label" htmlFor={`f-${field}`}>Upload JPG, PNG or WebP</label><input id={`f-${field}`} type="file" name="file" accept="image/jpeg,image/png,image/webp" className="block text-sm" required /></div>
                <div><label className="label" htmlFor={`a-${field}`}>Describe the image (alt text)</label><input id={`a-${field}`} name="alt" className="input" maxLength={200} /></div>
                <p className="hint">Use your own photos. Location data is removed automatically.</p>
                <SubmitButton className="btn btn-secondary btn-sm">Upload</SubmitButton>
              </ActionForm>
            </div>
          );
        })}
      </section>

      <section className="panel panel-pad" aria-labelledby="qr">
        <h2 id="qr" className="text-xl">DuitNow QR</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted">Buyers who choose DuitNow see this QR at checkout and pay you directly. UniHub never receives the money and does not verify bank settlement — you confirm each payment yourself. Only signed-in verified students of your university can view it.</p>
        <p className="mt-3 text-sm font-semibold">{biz.duitnow_qr_media_id ? 'A QR is on file.' : 'No QR uploaded — buyers cannot choose DuitNow until you add one.'}</p>
        {biz.duitnow_qr_media_id && <div className="mt-3 w-40 border border-line"><MediaImage id={biz.duitnow_qr_media_id} alt="Your DuitNow QR" className="w-full" /></div>}
        <ActionForm action={uploadBusinessMediaAction} className="mt-4 space-y-3">
          <input type="hidden" name="businessId" value={biz.id} />
          <input type="hidden" name="field" value="duitnow_qr" />
          <div><label className="label" htmlFor="f-qr">QR image</label><input id="f-qr" type="file" name="file" accept="image/jpeg,image/png,image/webp" className="block text-sm" required /></div>
          <label className="flex items-start gap-2 text-[0.9375rem]"><input type="checkbox" name="attest" className="check mt-1" required /> This QR belongs to my own account.</label>
          <SubmitButton className="btn btn-secondary btn-sm">{biz.duitnow_qr_media_id ? 'Replace QR' : 'Upload QR'}</SubmitButton>
        </ActionForm>
      </section>

      <section className="panel panel-pad" aria-labelledby="pp">
        <h2 id="pp" className="text-xl">Pickup points</h2>
        <p className="mt-1 text-sm text-muted">Where buyers collect orders. Use public, well-lit places.</p>
        {pickup.length === 0 ? <p className="mt-3 text-sm">No pickup points yet.</p> : (
          <ul className="mt-3 divide-y divide-line">
            {pickup.map((p) => (
              <li key={p.id} className="flex items-center justify-between py-2">{p.label}
                <ActionButton action={removePickupAction} fields={{ businessId: biz.id, id: p.id }} label="Remove" className="btn btn-quiet" />
              </li>
            ))}
          </ul>
        )}
        <ActionForm action={addPickupAction} className="mt-4 flex flex-wrap items-end gap-2" resetOnSuccess>
          <input type="hidden" name="businessId" value={biz.id} />
          <div className="min-w-64 flex-1"><label className="label" htmlFor="pl">New pickup point</label><input id="pl" name="label" className="input" required minLength={2} maxLength={120} placeholder="e.g. Library entrance" /></div>
          <SubmitButton className="btn btn-secondary">Add</SubmitButton>
        </ActionForm>
      </section>
    </div>
  );
}
