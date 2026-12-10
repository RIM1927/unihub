import { q } from '@/lib/db';
import { getActor } from '@/lib/session';
import { PageHeader } from '@/components/ui';
import { ActionForm, SubmitButton } from '@/components/forms';
import { contactAction } from '@/actions/public';

export const metadata = { title: 'Contact' };

export default async function Contact() {
  const [actor, setting] = await Promise.all([getActor(), q(`select value from app.app_settings where key='contact'`).then((r) => r.rows[0]?.value ?? {})]);
  const c = setting as { email?: string | null; phone?: string | null; address?: string | null };
  return (
    <div className="wrap grid gap-12 py-10 lg:grid-cols-[1.3fr_1fr]">
      <div>
        <PageHeader eyebrow="Contact" title="Talk to the UniHub team">Questions, partnership ideas from student councils or universities, press, or a safety concern.</PageHeader>
        <ActionForm action={contactAction} className="max-w-xl space-y-4" resetOnSuccess>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="name">Name</label><input id="name" name="name" required maxLength={100} defaultValue={actor?.displayName} className="input" /></div>
            <div><label className="label" htmlFor="email">Email</label><input id="email" name="email" type="email" required defaultValue={actor?.email} className="input" /></div>
          </div>
          <div><label className="label" htmlFor="topic">Topic</label><select id="topic" name="topic" className="input">
            {[['other', 'General question'], ['seller', 'Selling on UniHub'], ['safety', 'Safety concern'], ['press', 'Press or partnership'], ['account', 'My account']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
          <div><label className="label" htmlFor="body">Message</label><textarea id="body" name="body" required minLength={10} maxLength={4000} className="input" /></div>
          {/* honeypot */}
          <div className="hidden" aria-hidden="true"><label htmlFor="website">Website</label><input id="website" name="website" tabIndex={-1} autoComplete="off" /></div>
          <SubmitButton>Send message</SubmitButton>
        </ActionForm>
      </div>
      <aside className="space-y-6 lg:pt-28">
        <div className="border-t-2 border-navy pt-4">
          <p className="eyebrow">Direct contact</p>
          {c.email || c.phone || c.address ? (
            <ul className="mt-3 space-y-1">{c.email && <li><a className="link" href={`mailto:${c.email}`}>{c.email}</a></li>}{c.phone && <li>{c.phone}</li>}{c.address && <li className="whitespace-pre-line">{c.address}</li>}</ul>
          ) : <p className="mt-3 text-muted">Official contact details will be published here. Until then, please use the form — every message is read by the team.</p>}
        </div>
        <div className="border-t border-line pt-4 text-[0.9375rem]"><p className="font-semibold">Problem with an order?</p><p className="text-muted">Open a dispute from the order page so the moderator sees the full record.</p></div>
      </aside>
    </div>
  );
}
