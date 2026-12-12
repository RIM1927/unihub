import Link from 'next/link';
import { ActionForm, SubmitButton } from '@/components/forms';
import { resetPasswordAction } from '@/actions/session';

export const metadata = { title: 'Choose a new password' };

export default async function Reset({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  if (!token) return (<><h1 className="text-3xl">Link incomplete</h1><p className="mt-3"><Link href="/forgot-password" className="link">Request a new reset link</Link></p></>);
  return (
    <>
      <h1 className="text-3xl">Choose a new password</h1>
      <p className="mt-2 text-muted">You’ll be signed out of every device after changing it.</p>
      <ActionForm action={resetPasswordAction} className="mt-6 space-y-5">
        <input type="hidden" name="token" value={token} />
        <div><label className="label" htmlFor="password">New password</label><input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} className="input" />
          <p className="hint">At least 10 characters, with letters and a number.</p></div>
        <SubmitButton className="btn btn-primary w-full" pendingText="Saving…">Save new password</SubmitButton>
      </ActionForm>
    </>
  );
}
