import { studio } from '@/components/studio/context';
import { read } from '@/lib/db';
import { teamOf } from '@/server/studio-queries';
import { PageHeader } from '@/components/ui';
import { ActionForm, SubmitButton } from '@/components/forms';
import { BusinessFields, NoBusiness } from '@/components/studio/parts';
import { updateBusinessAction } from '@/actions/studio';

export const metadata = { title: 'Business settings' };

export default async function SettingsPage() {
  const { actor, biz } = await studio('/studio/settings');
  if (!biz) return <NoBusiness />;
  const team = await read({ userId: actor.id }, (db) => teamOf(db, biz.id));
  return (
    <div className="max-w-3xl space-y-10">
      <PageHeader eyebrow="Business" title="Settings">Payments, fulfilment, contact and cancellation rules. Name and description are on the Storefront page.</PageHeader>
      <section className="panel panel-pad">
        <ActionForm action={updateBusinessAction}>
          <input type="hidden" name="businessId" value={biz.id} />
          <BusinessFields b={biz} categories={[]} compact />
          <SubmitButton>Save settings</SubmitButton>
        </ActionForm>
      </section>
      <section aria-labelledby="team">
        <h2 id="team" className="mb-3 text-xl">Team</h2>
        <table className="table">
          <thead><tr><th>Name</th><th>Email</th><th>Role</th></tr></thead>
          <tbody>{team.map((m) => <tr key={m.email}><td className="font-semibold">{m.display_name}</td><td>{m.email}</td><td className="capitalize">{m.role}</td></tr>)}</tbody>
        </table>
        <p className="hint mt-2">Adding staff members is not available yet.</p>
      </section>
      <section className="text-sm text-muted">
        <p>University: {biz.university_name}. Status: {biz.status}. Business ID: <span className="tabular">{biz.id}</span></p>
      </section>
    </div>
  );
}
