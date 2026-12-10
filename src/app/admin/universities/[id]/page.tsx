import { notFound } from 'next/navigation';
import { read } from '@/lib/db';
import { UUID_RE } from '@/lib/action';
import { can } from '@/server/actor';
import { universityDetail } from '@/server/admin-queries';
import { AdminShell, staff } from '@/components/admin/kit';
import { ActionForm, SubmitButton } from '@/components/forms';
import { KeyValue, PageHeader } from '@/components/ui';
import { addCampusAction, domainAction, updateUniversityAction } from '@/actions/admin';

export default async function UniversityDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const actor = await staff(`/admin/universities/${id}`);
  const isPlatform = can(actor, 'university.manage', null);
  const isModHere = actor.roles.some((r) => r.role === 'campus_moderator' && r.universityId === id);
  if (!isPlatform && !isModHere) notFound();
  const d = await read({ userId: actor.id }, (db) => universityDetail(db, null, id));
  if (!d) notFound();
  const u = d.university;
  const editable = can(actor, 'university.manage', id);
  return (
    <AdminShell actor={actor} active="/admin/universities">
      <PageHeader eyebrow="University" title={u.name}>{u.short_name} · /{u.slug}. Directory entry only; no partnership or endorsement implied.</PageHeader>
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="panel panel-pad">
          <h2 className="mb-4 text-xl">Settings</h2>
          {editable ? (
            <ActionForm action={updateUniversityAction} className="grid gap-4 md:grid-cols-2">
              <input type="hidden" name="id" value={u.id} />
              <div className="md:col-span-2"><label className="label" htmlFor="name">Name</label><input id="name" name="name" className="input" defaultValue={u.name} required /></div>
              <div><label className="label" htmlFor="shortName">Short name</label><input id="shortName" name="shortName" className="input" defaultValue={u.short_name} required /></div>
              <div><label className="label" htmlFor="state">State</label><input id="state" name="state" className="input" defaultValue={u.state ?? ''} /></div>
              <label className="flex items-center gap-2"><input type="checkbox" name="publicBrowsing" defaultChecked={u.public_browsing} className="check" /> Guests can browse listings</label>
              <label className="flex items-center gap-2"><input type="checkbox" name="isActive" defaultChecked={u.is_active} className="check" /> Active in the directory</label>
              <div className="md:col-span-2"><SubmitButton>Save settings</SubmitButton></div>
            </ActionForm>
          ) : (
            <KeyValue items={[['Public browsing', u.public_browsing ? 'Yes' : 'Members only'], ['Active', u.is_active ? 'Yes' : 'No'], ['State', u.state ?? '—']]} />
          )}
        </section>
        <section className="panel panel-pad space-y-4">
          <h2 className="text-xl">Institutional email domains</h2>
          <p className="hint">Students with an address on these domains can verify by email code. Add only domains confirmed with the institution.</p>
          {d.domains.length === 0 ? <p className="text-muted">None configured — students use document verification.</p> : (
            <ul className="space-y-2">{d.domains.map((x) => (
              <li key={x.domain} className="flex items-center justify-between border-b border-line pb-2">
                <span className="font-semibold">{x.domain}</span>
                {editable && <ActionForm action={domainAction} className=""><input type="hidden" name="id" value={u.id} /><input type="hidden" name="domain" value={x.domain} /><input type="hidden" name="act" value="remove" /><SubmitButton className="btn btn-danger btn-sm">Remove</SubmitButton></ActionForm>}
              </li>))}</ul>
          )}
          {editable && (
            <ActionForm action={domainAction} className="flex flex-wrap items-end gap-2" resetOnSuccess>
              <input type="hidden" name="id" value={u.id} /><input type="hidden" name="act" value="add" />
              <div className="flex-1"><label className="label !text-sm" htmlFor="domain">Add domain</label><input id="domain" name="domain" className="input" placeholder="student.example.edu.my" /></div>
              <SubmitButton className="btn btn-secondary">Add</SubmitButton>
            </ActionForm>
          )}
        </section>
        <section className="panel panel-pad space-y-4">
          <h2 className="text-xl">Campuses</h2>
          <ul className="space-y-1">{d.campuses.map((c) => <li key={c.id}>{c.name}{c.city ? ` · ${c.city}` : ''}{!c.is_active && <span className="text-muted"> (inactive)</span>}</li>)}</ul>
          {editable && (
            <ActionForm action={addCampusAction} className="grid gap-2 md:grid-cols-[1fr_1fr_auto] md:items-end" resetOnSuccess>
              <input type="hidden" name="id" value={u.id} />
              <div><label className="label !text-sm" htmlFor="cname">Campus name</label><input id="cname" name="name" className="input" required /></div>
              <div><label className="label !text-sm" htmlFor="city">City</label><input id="city" name="city" className="input" /></div>
              <SubmitButton className="btn btn-secondary">Add campus</SubmitButton>
            </ActionForm>
          )}
        </section>
        <section className="panel panel-pad">
          <h2 className="mb-3 text-xl">Moderators</h2>
          {d.moderators.length === 0 ? <p className="text-muted">No campus moderators yet. Grant the role from a user’s page.</p> : <ul className="space-y-1">{d.moderators.map((m) => <li key={m.id}>{m.email}</li>)}</ul>}
        </section>
      </div>
    </AdminShell>
  );
}
