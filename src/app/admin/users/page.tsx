import Link from 'next/link';
import { read } from '@/lib/db';
import { can } from '@/server/actor';
import { listUsers } from '@/server/admin-queries';
import { AdminShell, FilterBar, hrefWith, pageNum, PlatformOnly, sp, staff, when, type SP } from '@/components/admin/kit';
import { DemoTag, EmptyState, PageHeader, Pagination } from '@/components/ui';

export default async function Users({ searchParams }: { searchParams: SP }) {
  const actor = await staff('/admin/users');
  if (!can(actor, 'user.manage', null)) return <AdminShell actor={actor} active="/admin/users"><PageHeader title="Users" /><PlatformOnly /></AdminShell>;
  const s = await searchParams;
  const values = { q: sp(s.q), suspended: sp(s.suspended) };
  const page = pageNum(s.page);
  const { rows, hasMore } = await read({ userId: actor.id }, (db) => listUsers(db, { ...values, page }));
  return (
    <AdminShell actor={actor} active="/admin/users">
      <PageHeader eyebrow="People" title="Users & roles" />
      <FilterBar action="/admin/users" values={values} fields={[
        { name: 'q', label: 'Email or name' },
        { name: 'suspended', label: 'Suspended', type: 'select', options: [['yes', 'Suspended'], ['no', 'Active']] },
      ]} />
      {rows.length === 0 ? <EmptyState title="No users match." /> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>User</th><th>Email verified</th><th>Affiliations</th><th>Roles</th><th>Last sign-in</th><th>State</th></tr></thead>
            <tbody>{rows.map((u) => (
              <tr key={u.id}>
                <td><Link className="link font-semibold" href={`/admin/users/${u.id}`}>{u.display_name}</Link>{u.is_synthetic && <span className="ml-2"><DemoTag /></span>}<div className="text-[0.8125rem] text-muted">{u.email}</div></td>
                <td>{u.email_verified_at ? 'Yes' : 'No'}</td><td className="text-sm">{u.memberships ?? '—'}</td><td className="text-sm">{u.roles ?? '—'}</td>
                <td className="whitespace-nowrap">{when(u.last_login_at)}</td>
                <td>{u.is_suspended ? <span className="tag tag-danger">Suspended</span> : <span className="tag tag-ok">Active</span>}</td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
      <Pagination page={page} hasMore={hasMore} makeHref={(p) => hrefWith('/admin/users', values, p)} />
    </AdminShell>
  );
}
