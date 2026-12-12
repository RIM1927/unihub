import Link from 'next/link';
import { requireActor } from '@/lib/session';
import { read } from '@/lib/db';
import { listConversations } from '@/server/messaging';
import { formatDateTime } from '@/lib/time';

export const metadata = { title: 'Messages' };

export default async function MessagesLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireActor('/messages');
  const convs = await read({ userId: actor.id }, (db) => listConversations(db, actor));
  return (
    <div className="wrap py-8">
      <h1 className="mb-6 border-b-2 border-navy pb-3 text-3xl">Messages</h1>
      <div className="grid gap-6 lg:grid-cols-[20rem_1fr]">
        <nav aria-label="Conversations" className="max-h-[70vh] overflow-y-auto border border-line bg-white">
          {convs.length ? <ul>{convs.map((c) => {
            const other = c.side === 'buyer' ? c.business_name : c.buyer_name;
            const ref = c.order_ref ?? c.booking_ref ?? c.request_ref;
            return (
              <li key={c.id} className="border-b border-line last:border-b-0">
                <Link href={`/messages/${c.id}`} className="block px-4 py-3 hover:bg-ivory">
                  <span className="flex items-center justify-between gap-2"><span className={`truncate ${c.unread ? 'font-bold' : 'font-semibold'}`}>{other}</span>
                    {c.unread > 0 && <span className="rounded-xs bg-navy px-1.5 text-[0.6875rem] font-bold text-ivory" aria-label={`${c.unread} unread`}>{c.unread}</span>}</span>
                  <span className="block truncate text-sm text-muted">{ref ? `${ref} · ` : ''}{c.last_body ?? 'No messages yet'}</span>
                  {c.last_message_at && <span className="block text-xs text-muted">{formatDateTime(c.last_message_at)}</span>}
                </Link>
              </li>
            );
          })}</ul> : <p className="p-4 text-sm text-muted">No conversations yet. Use “Message seller” on any listing, order or appointment.</p>}
        </nav>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
