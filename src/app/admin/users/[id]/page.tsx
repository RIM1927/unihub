import { notFound } from 'next/navigation';
import { read } from '@/lib/db';
import { UUID_RE } from '@/lib/action';
import { can } from '@/server/actor';
import { userDetail } from '@/server/admin-queries';
import { AdminShell, PlatformOnly, staff, when } from '@/components/admin/kit';
import { ActionForm, SubmitButton } from '@/components/forms';
import { KeyValue, PageHeader, StatusTag } from '@/components/ui';
import { grantRoleAction, revokeRoleAction, revokeSessionsAction, suspendUserAction } from '@/actions/admin';

export default async function UserDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const actor = await staff(`/admin/users/${id}`);
  if (!can(actor, 'user.manage', null)) return <AdminShell actor={actor} active="/admin/users"><PageHeader title="User" /><PlatformOnly /></AdminShell>;
  const d = await read({ userId: actor.id }, async (db) => ({ detail: await userDetail(db, id), unis: (await db.query(`select id, short_name from app.universities order by name`)).rows }));
  if (!d.detail) notFound();
  const { user, memberships, roles, businesses, sessions } = d.detail;
  return (
    <AdminShell actor={actor} active="/admin/users">
      <PageHeader eyebrow="User" title={user.display_name} actions={user.is_suspended ? <span className="tag tag-danger">Suspended</span> : <span className="tag tag-ok">Active</span>}>{user.email}</PageHeader>
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="panel panel-pad space-y-5">
          <KeyValue items={[
            ['Joined', when(user.created_at)], ['Email verified', user.email_verified_at ? when(user.email_verified_at) : 'Not verified'],
            ['Last sign-in', when(user.last_login_at)], ['Active sessions', String(sessions)], ['Suspension reason', user.suspended_reason ?? '—'],
          ]} />
          <div><h2 className="mb-2 text-lg">University affiliations</h2>
            {memberships.length === 0 ? <p className="text-muted">None.</p> : <ul className="space-y-1 text-sm">{memberships.map((m, i) => <li key={i}>{m.name} — <StatusTag status={m.status} /> {m.method && <span className="text-muted">({m.method.replace('_', ' ')})</span>}</li>)}</ul>}</div>
          <div><h2 className="mb-2 text-lg">Businesses</h2>
            {businesses.length === 0 ? <p className="text-muted">None.</p> : <ul className="space-y-1 text-sm">{businesses.map((b) => <li key={b.id}>{b.name} · {b.short_name} · {b.role} — <StatusTag status={b.status} /></li>)}</ul>}</div>
        </section>
        <section className="space-y-6">
          <div className="panel panel-pad space-y-3">
            <h2 className="text-lg">Account access</h2>
            <ActionForm action={suspendUserAction} className="space-y-3">
              <input type="hidden" name="id" value={user.id} />
              {user.is_suspended ? <button name="act" value="restore" className="btn btn-secondary">Restore account</button> : (<>
                <div><label htmlFor="reason" className="label">Suspension reason</label><input id="reason" name="reason" className="input" required /></div>
                <button name="act" value="suspend" className="btn btn-danger">Suspend and sign out</button>
              </>)}
            </ActionForm>
            <ActionForm action={revokeSessionsAction}><input type="hidden" name="id" value={user.id} /><SubmitButton className="btn btn-secondary btn-sm">Revoke all sessions</SubmitButton></ActionForm>
          </div>
          <div className="panel panel-pad space-y-4">
            <h2 className="text-lg">Roles</h2>
            {roles.length === 0 ? <p className="text-muted">No staff roles.</p> : (
              <ul className="space-y-2">{roles.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 border-b border-line pb-2">
                  <span>{r.role_code.replace('_', ' ')}{r.short_name ? ` · ${r.short_name}` : ''} <span className="text-[0.8125rem] text-muted">since {when(r.granted_at)}</span></span>
                  <ActionForm action={revokeRoleAction} className=""><input type="hidden" name="roleId" value={r.id} /><SubmitButton className="btn btn-danger btn-sm">Revoke</SubmitButton></ActionForm>
                </li>))}</ul>
            )}
            <ActionForm action={grantRoleAction} className="grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
              <input type="hidden" name="id" value={user.id} />
              <div><label htmlFor="role" className="label !text-sm">Role</label>
                <select id="role" name="role" className="input"><option value="campus_moderator">Campus moderator</option><option value="platform_admin">Platform administrator</option></select></div>
              <div><label htmlFor="uni" className="label !text-sm">University (moderators)</label>
                <select id="uni" name="universityId" className="input"><option value="">—</option>{d.unis.map((u) => <option key={u.id} value={u.id}>{u.short_name}</option>)}</select></div>
              <SubmitButton>Grant</SubmitButton>
            </ActionForm>
          </div>
        </section>
      </div>
    </AdminShell>
  );
}
