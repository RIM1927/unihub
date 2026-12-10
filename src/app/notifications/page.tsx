import Link from 'next/link';
import { requireActor } from '@/lib/session';
import { read } from '@/lib/db';
import { formatDateTime } from '@/lib/time';
import { EmptyState, PageHeader } from '@/components/ui';
import { ActionButton } from '@/components/forms';
import { markNotificationsRead } from '@/actions/buyer';

export const metadata = { title: 'Notifications' };

export default async function Notifications() {
  const actor = await requireActor('/notifications');
  const rows = await read({ userId: actor.id }, async (db) => (await db.query(`select * from app.notifications where user_id=$1 order by created_at desc limit 100`, [actor.id])).rows);
  const unread = rows.filter((r) => !r.read_at).length;
  return (
    <div className="wrap max-w-3xl py-10">
      <PageHeader eyebrow="Notifications" title="What’s new" actions={unread ? <ActionButton action={markNotificationsRead} fields={{}} label="Mark all as read" className="btn btn-secondary btn-sm" /> : undefined}>
        <Link className="link" href="/account/settings">Notification settings</Link>
      </PageHeader>
      {rows.length ? (
        <ul>{rows.map((n) => (
          <li key={n.id} className={`border-b border-line py-4 ${n.read_at ? '' : 'border-l-4 border-l-navy pl-4'}`}>
            <p className="text-xs text-muted">{formatDateTime(n.created_at)}{!n.read_at && <span className="ml-2 font-bold text-navy">New</span>}</p>
            <p className="font-semibold">{n.link_path ? <Link href={n.link_path} className="hover:underline">{n.title}</Link> : n.title}</p>
            {n.body && <p className="whitespace-pre-line text-[0.9375rem] text-muted">{n.body}</p>}
          </li>))}</ul>
      ) : <EmptyState title="You’re all caught up" />}
    </div>
  );
}
