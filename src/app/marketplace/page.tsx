import { redirect } from 'next/navigation';
import { browsingUniversity } from '@/lib/campus';

export default async function Marketplace() {
  const c = await browsingUniversity();
  redirect(c ? `/campus/${c.slug}` : '/campuses');
}
