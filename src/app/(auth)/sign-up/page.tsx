import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getActor } from '@/lib/session';
import { ActionForm, SubmitButton } from '@/components/forms';
import { signUp } from '@/actions/session';

export const metadata = { title: 'Create an account' };

export default async function SignUp() {
  if (await getActor()) redirect('/account');
  return (
    <>
      <h1 className="text-3xl">Create your account</h1>
      <p className="mt-2 text-muted">One account lets you buy and sell. You’ll verify your student status next.</p>
      <ActionForm action={signUp} className="mt-6 space-y-5">
        <div><label className="label" htmlFor="displayName">Name shown to sellers and buyers</label><input id="displayName" name="displayName" autoComplete="name" required maxLength={80} className="input" /></div>
        <div><label className="label" htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="email" required className="input" />
          <p className="hint">Any email works for your account. Your university email can be added during student verification.</p></div>
        <div><label className="label" htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} className="input" aria-describedby="pw-hint" />
          <p className="hint" id="pw-hint">At least 10 characters, with letters and a number.</p></div>
        <label className="flex items-start gap-2 text-[0.9375rem]"><input type="checkbox" name="terms" required className="check mt-1" />
          <span>I agree to the <Link href="/legal/terms" className="link">Terms of Service</Link> and <Link href="/legal/privacy" className="link">Privacy Policy</Link>, and I’ll follow the <Link href="/community-guidelines" className="link">Community Guidelines</Link>.</span></label>
        <SubmitButton className="btn btn-primary w-full" pendingText="Creating account…">Create account</SubmitButton>
      </ActionForm>
      <p className="mt-6 text-sm">Already have an account? <Link href="/sign-in" className="link">Sign in</Link></p>
    </>
  );
}
