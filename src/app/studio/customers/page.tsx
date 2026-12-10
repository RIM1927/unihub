import { studio } from '@/components/studio/context';
import { read } from '@/lib/db';
import { customersOf } from '@/server/studio-queries';
import { EmptyState, PageHeader, Price } from '@/components/ui';
import { NoBusiness } from '@/components/studio/parts';
import { formatDate } from '@/lib/time';

export const metadata = { title: 'Customers' };

export default async function CustomersPage() {
  const { actor, biz } = await studio('/studio/customers');
  if (!biz) return <NoBusiness />;
  const rows = await read({ userId: actor.id }, (db) => customersOf(db, biz.id));
  return (
    <div>
      <PageHeader eyebrow="People" title="Customers">Students who have ordered or booked with you. Only their display name is shown; contact them through UniHub messages.</PageHeader>
      {rows.length === 0 ? <EmptyState title="No customers yet">Your first order or booking will appear here.</EmptyState> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Customer</th><th className="text-right">Transactions</th><th className="text-right">Completed</th><th className="text-right">Spent (completed)</th><th>Last activity</th></tr></thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.buyer_id}>
                  <td className="font-semibold">{c.display_name}</td>
                  <td className="text-right tabular">{c.transactions}</td>
                  <td className="text-right tabular">{c.completed}</td>
                  <td className="text-right"><Price sen={c.spent_sen} /></td>
                  <td>{formatDate(c.last_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
