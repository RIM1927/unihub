import Link from 'next/link';
import { read } from '@/lib/db';
import { can } from '@/server/actor';
import { listUniversities, scopeOf } from '@/server/admin-queries';
import { AdminShell, staff } from '@/components/admin/kit';
import { ActionForm, SubmitButton } from '@/components/forms';
import { EmptyState, PageHeader } from '@/components/ui';
import { createUniversityAction } from '@/actions/admin';

export default async function Universities() {
  const actor = await staff('/admin/universities');
  const scope = scopeOf(actor, 'university.manage') ?? null;
  // Moderators have no university.manage grant: show the universities they moderate, read-only.
  const visible = can(actor, 'university.manage', null) ? null : actor.roles.filter((r) => r.universityId).map((r) => r.universityId as string);
  const rows = await read({ userId: actor.id }, (db) => listUniversities(db, scope && scope.length ? scope : visible));
  return (
    <AdminShell actor={actor} active="/admin/universities">
      <PageHeader eyebrow="Directory" title="Universities & campuses">
        Universities appear as a directory for campus selection. Listing one does not imply any partnership with, or endorsement by, that university.
      </PageHeader>
      {rows.length === 0 ? <EmptyState title="No universities in your scope." /> : (
        <div className="table-wrap mb-10">
          <table className="table">
            <thead><tr><th>University</th><th>State</th><th>Campuses</th><th>Email domains</th><th>Verified students</th><th>Public browsing</th><th>Active</th></tr></thead>
            <tbody>{rows.map((u) => (
              <tr key={u.id}>
                <td><Link className="link font-semibold" href={`/admin/universities/${u.id}`}>{u.name}</Link><div className="text-[0.8125rem] text-muted">{u.short_name} · /{u.slug}</div></td>
                <td>{u.state ?? '—'}</td><td>{u.campuses}</td><td>{u.domains}</td><td>{u.verified}</td>
                <td>{u.public_browsing ? 'Yes' : 'Members only'}</td><td>{u.is_active ? <span className="tag tag-ok">Active</span> : <span className="tag tag-neutral">Inactive</span>}</td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
      {can(actor, 'university.manage', null) && (
        <section className="panel panel-pad" aria-labelledby="add-uni">
          <h2 id="add-uni" className="mb-4 text-xl">Add a university</h2>
          <ActionForm action={createUniversityAction} className="grid gap-4 md:grid-cols-4" resetOnSuccess>
            <div><label className="label" htmlFor="slug">Slug</label><input id="slug" name="slug" className="input" required pattern="[a-z0-9-]+" placeholder="e.g. uitm" /></div>
            <div className="md:col-span-2"><label className="label" htmlFor="name">Full name</label><input id="name" name="name" className="input" required /></div>
            <div><label className="label" htmlFor="shortName">Short name</label><input id="shortName" name="shortName" className="input" required /></div>
            <div><label className="label" htmlFor="state">State</label><input id="state" name="state" className="input" /></div>
            <div className="flex items-end md:col-span-3"><SubmitButton>Add university</SubmitButton></div>
          </ActionForm>
          <p className="hint mt-3">New universities start inactive with one “Main campus”. Configure email domains only after confirming them with the institution.</p>
        </section>
      )}
    </AdminShell>
  );
}
