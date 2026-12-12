import { FounderGrid, getFounders } from '@/components/founders';
import { PageHeader } from '@/components/ui';

export const metadata = { title: 'Meet the founders' };

export default async function Founders() {
  const { founders, preview } = await getFounders();
  return (
    <div className="wrap py-10">
      <PageHeader eyebrow="Meet the founders" title="The team behind UniHub">Students who got tired of running campus businesses out of group chats.</PageHeader>
      {founders.length ? <FounderGrid founders={founders} preview={preview} /> : <p className="text-muted">Founder profiles will be published once confirmed.</p>}
    </div>
  );
}
