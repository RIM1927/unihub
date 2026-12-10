import Link from 'next/link';
import { ActionForm, SubmitButton } from '@/components/forms';
import { verifyEmailAction } from '@/actions/session';

export const metadata = { title: 'Confirm email' };

export default async function VerifyEmail({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  if (!token) return (<><h1 className="text-3xl">Link incomplete</h1><Link href="/account/verification" className="btn btn-secondary mt-6">Send a new link</Link></>);
  return (
    <>
      <h1 className="text-3xl">Confirm your email</h1>
      <p className="mt-3">One click to confirm this address belongs to you.</p>
      <ActionForm action={verifyEmailAction} className="mt-6 space-y-4">
        <input type="hidden" name="token" value={token} />
        <SubmitButton className="btn btn-primary" pendingText="Confirming…">Confirm email address</SubmitButton>
      </ActionForm>
    </>
  );
}
