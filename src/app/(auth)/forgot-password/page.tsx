import Link from 'next/link';
import { ActionForm, SubmitButton } from '@/components/forms';
import { forgotPassword } from '@/actions/session';

export const metadata = { title: 'Forgot password' };

export default function Forgot() {
  return (
    <>
      <h1 className="text-3xl">Reset your password</h1>
      <p className="mt-2 text-muted">Enter your account email and we’ll send a link to choose a new password.</p>
      <ActionForm action={forgotPassword} className="mt-6 space-y-5">
        <div><label className="label" htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="email" required className="input" /></div>
        <SubmitButton className="btn btn-primary w-full" pendingText="Sending…">Send reset link</SubmitButton>
      </ActionForm>
      <p className="mt-6 text-sm"><Link href="/sign-in" className="link">Back to sign in</Link></p>
    </>
  );
}
