import { read } from '@/lib/db';
import { can } from '@/server/actor';
import { settingsData } from '@/server/admin-queries';
import { emailProviderConfigured } from '@/server/email';
import { allowSyntheticPolicies } from '@/server/commission';
import { AdminShell, PlatformOnly, staff } from '@/components/admin/kit';
import { ActionForm, SubmitButton } from '@/components/forms';
import { KeyValue, PageHeader } from '@/components/ui';
import { saveSettingsAction } from '@/actions/admin';

export default async function Settings() {
  const actor = await staff('/admin/settings');
  if (!can(actor, 'content.manage', null)) return <AdminShell actor={actor} active="/admin/settings"><PageHeader title="Settings" /><PlatformOnly /></AdminShell>;
  const s = await read({ userId: actor.id }, (db) => settingsData(db));
  const contact = (s.contact ?? {}) as { email?: string | null; phone?: string | null; address?: string | null };
  return (
    <AdminShell actor={actor} active="/admin/settings">
      <PageHeader eyebrow="Platform" title="Settings" />
      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <section className="panel panel-pad">
          <ActionForm action={saveSettingsAction} className="grid gap-4 md:grid-cols-3">
            <div><label className="label" htmlFor="oa">Order acceptance window (hours)</label><input id="oa" name="order_accept_window_hours" type="number" min={1} max={720} className="input" defaultValue={String(s.order_accept_window_hours ?? 12)} /></div>
            <div><label className="label" htmlFor="rw">Review window (days)</label><input id="rw" name="review_window_days" type="number" min={1} max={720} className="input" defaultValue={String(s.review_window_days ?? 7)} /></div>
            <div><label className="label" htmlFor="dw">Dispute window (days)</label><input id="dw" name="dispute_window_days" type="number" min={1} max={720} className="input" defaultValue={String(s.dispute_window_days ?? 7)} /></div>
            <fieldset className="grid gap-4 md:col-span-3 md:grid-cols-3">
              <legend className="label">Public contact details</legend>
              <p className="hint md:col-span-3 -mt-1">Leave blank until the founders confirm official details. Blank fields are not shown publicly.</p>
              <div><label className="label !text-sm" htmlFor="ce">Email</label><input id="ce" name="contactEmail" type="email" className="input" defaultValue={contact.email ?? ''} /></div>
              <div><label className="label !text-sm" htmlFor="cp">Phone</label><input id="cp" name="contactPhone" className="input" defaultValue={contact.phone ?? ''} /></div>
              <div><label className="label !text-sm" htmlFor="ca">Address</label><input id="ca" name="contactAddress" className="input" defaultValue={contact.address ?? ''} /></div>
            </fieldset>
            <div className="md:col-span-3"><SubmitButton>Save settings</SubmitButton></div>
          </ActionForm>
        </section>
        <aside className="panel panel-pad h-fit">
          <h2 className="mb-3 text-lg">Environment</h2>
          <KeyValue items={[
            ['Commission live flag', String(s.commission_live ?? false)],
            ['Synthetic policies honoured', allowSyntheticPolicies() ? 'Yes (non-production)' : 'No'],
            ['Email provider', emailProviderConfigured() ? 'Configured' : 'Not configured — emails stay in the outbox'],
          ]} />
        </aside>
      </div>
    </AdminShell>
  );
}
