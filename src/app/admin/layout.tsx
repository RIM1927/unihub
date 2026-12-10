import type { Metadata } from 'next';
import { staff } from '@/components/admin/kit';

export const metadata: Metadata = { title: 'Administration', robots: { index: false, follow: false } };

/** Guard for every /admin route. Pages re-check and scope their own data. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await staff('/admin');
  return <>{children}</>;
}
