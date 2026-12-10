import { requireActor } from '@/lib/session';
import { read } from '@/lib/db';
import { listUniversities } from '@/server/universities';
import { formatDateTime } from '@/lib/time';
import { PageHeader, StatusTag } from '@/components/ui';
import { ActionForm, ActionButton, SubmitButton } from '@/components/forms';
import { confirmCodeAction, documentVerificationAction, startEmailVerificationAction } from '@/actions/buyer';
import { resendVerification } from '@/actions/session';

export const metadata = { title: 'Student verification' };

export default async function Verification({ searchParams }: { searchParams: Promise<{ welcome?: string; email?: string }> }) {
  const actor = await requireActor('/account/verification');
  const sp = await searchParams;
  const [unis, reqs, domains] = await Promise.all([
    listUniversities(),
    read({ userId: actor.id }, async (db) => (await db.query(
      `select v.id, v.method, v.status, v.decision_reason, v.created_at, v.institutional_email, v.code_expires_at, u.name, u.short_name
         from app.verification_requests v join app.universities u on u.id=v.university_id where v.user_id=$1 order by v.created_at desc limit 20`, [actor.id])).rows),
    read({}, async (db) => (await db.query(`select university_id, string_agg(domain::text, ', ') d from app.university_email_domains group by 1`)).rows),
  ]);
  const domainOf = Object.fromEntries(domains.map((d) => [d.university_id, d.d]));
  const pendingCode = reqs.find((r) => r.method === 'institutional_email' && r.status === 'pending' && new Date(r.code_expires_at) > new Date());
  return (
    <>
      <PageHeader eyebrow="Verification" title="Student verification">
        Your email confirmation proves you own your login address. Student verification is separate: it shows you belong to a university, and it’s what lets you order, book and sell there.
      </PageHeader>
      {sp.welcome && <p className="notice notice-ok mb-6">Account created. We emailed a confirmation link to {actor.email}.</p>}
      {sp.email && <p className="notice notice-ok mb-6">Email confirmed.</p>}

      <section className="mb-10">
        <h2 className="border-b-2 border-navy pb-2 text-xl">1 · Email address</h2>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <StatusTag status={actor.emailVerified ? 'confirmed' : 'pending'} label={actor.emailVerified ? 'Email confirmed' : 'Email not confirmed'} />
          <span className="text-muted">{actor.email}</span>
          {!actor.emailVerified && <ActionButton action={resendVerification} fields={{}} label="Resend confirmation link" className="btn btn-secondary btn-sm" />}
        </div>
      </section>

      <section className="mb-10">
        <h2 className="border-b-2 border-navy pb-2 text-xl">2 · University affiliation</h2>
        {actor.memberships.length > 0 && (
          <ul className="mt-3 space-y-2">{actor.memberships.map((m) => <li key={m.universityId} className="flex flex-wrap items-center gap-3"><span className="font-semibold">{m.universityName}</span><StatusTag status={m.status} /></li>)}</ul>
        )}
        {!actor.emailVerified ? <p className="notice mt-4">Confirm your email address first.</p> : (
          <div className="mt-6 grid gap-8 xl:grid-cols-2">
            <div className="panel panel-pad">
              <h3 className="text-lg">Fastest: university email</h3>
              <p className="mt-1 text-sm text-muted">We send a 6-digit code to your student email. Only available where the university’s email domain is configured.</p>
              {pendingCode ? (
                <ActionForm action={confirmCodeAction} className="mt-4 space-y-3">
                  <input type="hidden" name="requestId" value={pendingCode.id} />
                  <p className="text-sm">Code sent to <strong>{pendingCode.institutional_email}</strong>. It expires at {formatDateTime(pendingCode.code_expires_at)}.</p>
                  <div><label className="label" htmlFor="code">6-digit code</label><input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required className="input w-40 tracking-[0.3em]" /></div>
                  <SubmitButton className="btn btn-primary btn-sm">Verify</SubmitButton>
                </ActionForm>
              ) : (
                <ActionForm action={startEmailVerificationAction} className="mt-4 space-y-3">
                  <div><label className="label" htmlFor="u1">University</label>
                    <select id="u1" name="universityId" required className="input">{unis.map((u) => <option key={u.id} value={u.id} disabled={!domainOf[u.id]}>{u.name}{domainOf[u.id] ? ` (${domainOf[u.id]})` : ' — use document instead'}</option>)}</select></div>
                  <div><label className="label" htmlFor="em">University email</label><input id="em" name="email" type="email" required className="input" /></div>
                  <SubmitButton className="btn btn-primary btn-sm">Send code</SubmitButton>
                </ActionForm>
              )}
            </div>
            <div className="panel panel-pad">
              <h3 className="text-lg">Student ID or offer letter</h3>
              <p className="mt-1 text-sm text-muted">A campus moderator checks your name, university and that the document is current. Files are stored privately, seen only by reviewers, and deleted 30 days after the decision.</p>
              <ActionForm action={documentVerificationAction} className="mt-4 space-y-3">
                <div><label className="label" htmlFor="u2">University</label><select id="u2" name="universityId" required className="input">{unis.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></div>
                <div><label className="label" htmlFor="doc">Document</label><input id="doc" name="document" type="file" required accept="image/jpeg,image/png,image/webp,application/pdf" className="block text-sm" />
                  <p className="hint">JPG, PNG, WebP or PDF, up to 8 MB. Cover your IC number if it appears.</p></div>
                <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="consent" required className="check mt-0.5" /> I agree to UniHub moderators reviewing this document to confirm my student status.</label>
                <SubmitButton className="btn btn-primary btn-sm" pendingText="Uploading…">Submit for review</SubmitButton>
              </ActionForm>
            </div>
          </div>
        )}
      </section>

      {reqs.length > 0 && (
        <section><h2 className="border-b-2 border-navy pb-2 text-xl">History</h2>
          <div className="table-wrap"><table className="table"><thead><tr><th>Date</th><th>University</th><th>Method</th><th>Status</th><th>Note</th></tr></thead>
            <tbody>{reqs.map((r) => <tr key={r.id}><td>{formatDateTime(r.created_at)}</td><td>{r.short_name}</td><td>{r.method === 'document' ? 'Document' : 'University email'}</td><td><StatusTag status={r.status} /></td><td className="text-sm">{r.decision_reason ?? ''}{r.status === 'rejected' && ' — you can resubmit above.'}</td></tr>)}</tbody></table></div>
        </section>
      )}
    </>
  );
}
