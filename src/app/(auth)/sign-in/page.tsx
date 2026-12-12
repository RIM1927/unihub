import { safeNext } from '@/lib/safe-next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getActor } from '@/lib/session';
import { ActionForm, SubmitButton } from '@/components/forms';
import { signIn } from '@/actions/session';

export const metadata = { title: 'Sign in' };

export default async function SignIn({ searchParams }: { searchParams: Promise<{ next?: string; reset?: string }> }) {
  const sp = await searchParams;
  if (await getActor()) redirect(safeNext(sp.next));
  return (
    <>
      <h1 className="text-3xl">Sign in</h1>
      {sp.reset && <p className="notice notice-ok mt-4">Password updated. Sign in with your new password.</p>}
      <ActionForm action={signIn} className="mt-6 space-y-5">
        <input type="hidden" name="next" value={sp.next ?? ''} />
        <div><label className="label" htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="email" required className="input" /></div>
        <div><label className="label" htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required className="input" /></div>
        <SubmitButton className="btn btn-primary w-full" pendingText="Signing in…">Sign in</SubmitButton>
      </ActionForm>
      <div className="mt-6 flex justify-between text-sm">
        <Link href="/forgot-password" className="link">Forgot password?</Link>
        <Link href="/sign-up" className="link">Create an account</Link>
      </div>
    </>
  );
}
