import { requireActor } from '@/lib/session';
import { q } from '@/lib/db';
import { NOTIFICATION_TYPES } from '@/server/notify';
import { PageHeader } from '@/components/ui';
import { ActionForm, SubmitButton } from '@/components/forms';
import { savePreferences, saveProfile } from '@/actions/buyer';
import { emailProviderConfigured } from '@/server/email';

export const metadata = { title: 'Settings' };

export default async function Settings() {
  const actor = await requireActor('/account/settings');
  const [profile, prefs] = await Promise.all([
    q(`select display_name, phone from app.profiles where id=$1`, [actor.id]).then((r) => r.rows[0]),
    q(`select type, in_app, email from app.notification_preferences where user_id=$1`, [actor.id]).then((r) => Object.fromEntries(r.rows.map((x) => [x.type, x]))),
  ]);
  return (
    <>
      <PageHeader eyebrow="Settings" title="Profile and notifications" />
      <section className="max-w-xl">
        <h2 className="text-xl">Profile</h2>
        <ActionForm action={saveProfile} className="mt-4 space-y-4">
          <div><label className="label" htmlFor="dn">Display name</label><input id="dn" name="displayName" defaultValue={profile.display_name} required maxLength={80} className="input" /></div>
          <div><label className="label" htmlFor="ph">Phone (optional)</label><input id="ph" name="phone" defaultValue={profile.phone ?? ''} className="input" inputMode="tel" />
            <p className="hint">Never shown publicly. Sellers only see it if you share it in a message.</p></div>
          <p className="text-sm text-muted">Account email: {actor.email}</p>
          <SubmitButton>Save profile</SubmitButton>
        </ActionForm>
      </section>
      <section className="mt-12">
        <h2 className="text-xl">Notifications</h2>
        {!emailProviderConfigured() && <p className="notice mt-3">Email delivery isn’t configured on this server yet, so only in-app notifications are delivered. Your email choices are saved for when it is.</p>}
        <ActionForm action={savePreferences} className="mt-4">
          <div className="table-wrap"><table className="table max-w-2xl"><thead><tr><th>Type</th><th>In app</th><th>Email</th></tr></thead><tbody>
            {Object.entries(NOTIFICATION_TYPES).map(([k, label]) => (
              <tr key={k}><td>{label}<input type="hidden" name="types" value={k} /></td>
                <td><input type="checkbox" name={`in_app:${k}`} aria-label={`${label} in app`} defaultChecked={prefs[k]?.in_app ?? true} className="check" /></td>
                <td><input type="checkbox" name={`email:${k}`} aria-label={`${label} by email`} defaultChecked={prefs[k]?.email ?? k !== 'message'} className="check" /></td></tr>))}
          </tbody></table></div>
          <p className="hint mt-2">Security emails (password reset, sign-in links) are always sent.</p>
          <div className="mt-4"><SubmitButton>Save preferences</SubmitButton></div>
        </ActionForm>
      </section>
    </>
  );
}
