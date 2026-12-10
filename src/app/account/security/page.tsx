import { requireActor, getSession } from '@/lib/session';
import { q } from '@/lib/db';
import { formatDateTime } from '@/lib/time';
import { PageHeader } from '@/components/ui';
import { ActionForm, ActionButton, SubmitButton } from '@/components/forms';
import { changePasswordAction, signOutOthers } from '@/actions/session';

export const metadata = { title: 'Security' };

export default async function Security() {
  const actor = await requireActor('/account/security');
  const s = await getSession();
  const sessions = (await q(`select id, user_agent, created_at, last_seen_at from app.sessions where user_id=$1 and revoked_at is null and expires_at > now() order by last_seen_at desc`, [actor.id])).rows;
  return (
    <>
      <PageHeader eyebrow="Security" title="Password and sessions" />
      <section className="max-w-xl">
        <h2 className="text-xl">Change password</h2>
        <ActionForm action={changePasswordAction} className="mt-4 space-y-4" resetOnSuccess>
          <div><label className="label" htmlFor="cur">Current password</label><input id="cur" name="current" type="password" autoComplete="current-password" required className="input" /></div>
          <div><label className="label" htmlFor="nx">New password</label><input id="nx" name="next" type="password" autoComplete="new-password" required minLength={10} className="input" /><p className="hint">At least 10 characters with letters and a number.</p></div>
          <SubmitButton>Change password</SubmitButton>
        </ActionForm>
      </section>
      <section className="mt-12">
        <h2 className="text-xl">Signed-in devices</h2>
        <ul className="mt-2">{sessions.map((x) => (
          <li key={x.id} className="border-b border-line py-3 text-[0.9375rem]">
            <span className="font-semibold">{x.id === s?.sessionId ? 'This device' : (x.user_agent ?? 'Unknown device').slice(0, 80)}</span>
            <span className="block text-sm text-muted">Signed in {formatDateTime(x.created_at)} · last active {formatDateTime(x.last_seen_at)}</span>
          </li>))}</ul>
        {sessions.length > 1 && <div className="mt-4"><ActionButton action={signOutOthers} fields={{}} label="Sign out of all other devices" className="btn btn-secondary" /></div>}
      </section>
    </>
  );
}
