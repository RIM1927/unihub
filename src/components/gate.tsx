import Link from 'next/link';

/** Explains why the visitor can't transact yet, with the one next step. */
export function TransactGate({ reason, universityName, next }: { reason: string; universityName: string; next: string }) {
  const msg: Record<string, [string, string, string]> = {
    sign_in: ['Sign in to order, book or message the seller.', 'Sign in', `/sign-in?next=${encodeURIComponent(next)}`],
    email_unverified: ['Confirm your email address first — check your inbox for the link.', 'Resend link', '/account/verification'],
    not_member: [`Only verified students of ${universityName} can transact here.`, 'Verify your student status', '/account/verification'],
    suspended: ['Your account is suspended.', 'Contact support', '/contact'],
  };
  const [text, cta, href] = msg[reason] ?? msg.sign_in;
  return (
    <div className="notice">
      <p>{text}</p>
      <Link href={href} className="btn btn-primary btn-sm mt-3">{cta}</Link>
      {reason === 'sign_in' && <p className="hint mt-2">New here? <Link href="/sign-up" className="link">Create an account</Link></p>}
    </div>
  );
}
