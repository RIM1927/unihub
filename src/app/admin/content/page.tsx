import { read } from '@/lib/db';
import { can } from '@/server/actor';
import { contentData } from '@/server/admin-queries';
import { AdminShell, PlatformOnly, staff } from '@/components/admin/kit';
import { ActionForm, SubmitButton } from '@/components/forms';
import { PageHeader } from '@/components/ui';
import { saveHackathonAction, updateFounderAction } from '@/actions/admin';

function HackathonForm({ e }: { e?: Record<string, any> }) {
  const k = e?.id ?? 'new';
  const f = (name: string, label: string, props: Record<string, unknown> = {}) => (
    <div><label className="label !text-sm" htmlFor={`${name}-${k}`}>{label}</label><input id={`${name}-${k}`} name={name} className="input" defaultValue={e?.[name.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`)] ?? ''} {...props} /></div>
  );
  const t = (name: string, label: string) => (
    <div className="md:col-span-2"><label className="label !text-sm" htmlFor={`${name}-${k}`}>{label}</label><textarea id={`${name}-${k}`} name={name} className="input !min-h-20" defaultValue={e?.[name.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`)] ?? ''} /></div>
  );
  return (
    <ActionForm action={saveHackathonAction} className="grid gap-3 md:grid-cols-2" resetOnSuccess={!e}>
      {e && <input type="hidden" name="id" value={e.id} />}
      {f('hackathonName', 'Hackathon name')}
      {f('eventDate', 'Event date', { type: 'date' })}
      {t('teamInfo', 'Team')}
      {t('motivation', 'Why we built UniHub')}
      {t('journey', 'Development journey')}
      {f('achievement', 'Achievement (factual)')}
      {f('award', 'Award (exact name)')}
      {f('verificationSourceUrl', 'Verification source URL', { type: 'url', placeholder: 'https://…' })}
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="awardVerified" defaultChecked={e?.award_verified} className="check" /> Award verified</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="publish" defaultChecked={e?.is_published} className="check" /> Published</label>
      </div>
      <div className="md:col-span-2"><SubmitButton className="btn btn-secondary btn-sm">{e ? 'Save entry' : 'Add entry'}</SubmitButton></div>
    </ActionForm>
  );
}

export default async function Content() {
  const actor = await staff('/admin/content');
  if (!can(actor, 'content.manage', null)) return <AdminShell actor={actor} active="/admin/content"><PageHeader title="Content" /><PlatformOnly /></AdminShell>;
  const { founders, hackathon } = await read({ userId: actor.id }, (db) => contentData(db));
  return (
    <AdminShell actor={actor} active="/admin/content">
      <PageHeader eyebrow="Brand story" title="Founders & hackathon story" />
      <section aria-labelledby="founders" className="mb-12">
        <h2 id="founders" className="mb-2 text-xl">Founders</h2>
        <p className="notice notice-warn mb-5">Enter only details each founder has confirmed. A profile can be published only with a name, position and biography, and only after that founder has given written consent to publish their photo and details. Portraits are the supplied originals, cropped only.</p>
        <div className="space-y-5">
          {founders.map((fp) => (
            <div key={fp.slot} className="panel panel-pad grid gap-5 md:grid-cols-[10rem_1fr]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={fp.portrait_path} alt={fp.alt_text ?? `Founder portrait, slot ${fp.slot}`} className="aspect-[4/5] w-40 object-cover" />
              <ActionForm action={updateFounderAction} className="grid gap-3 md:grid-cols-2">
                <input type="hidden" name="slot" value={fp.slot} />
                <p className="eyebrow md:col-span-2">Slot {fp.slot} · {fp.is_published ? 'Published' : 'Not published'}</p>
                <div><label className="label !text-sm" htmlFor={`fn-${fp.slot}`}>Full name</label><input id={`fn-${fp.slot}`} name="fullName" className="input" defaultValue={fp.full_name ?? ''} /></div>
                <div><label className="label !text-sm" htmlFor={`fpos-${fp.slot}`}>Position</label><input id={`fpos-${fp.slot}`} name="position" className="input" defaultValue={fp.position ?? ''} /></div>
                <div className="md:col-span-2"><label className="label !text-sm" htmlFor={`fb-${fp.slot}`}>Biography</label><textarea id={`fb-${fp.slot}`} name="biography" className="input !min-h-20" defaultValue={fp.biography ?? ''} /></div>
                <div className="md:col-span-2"><label className="label !text-sm" htmlFor={`fc-${fp.slot}`}>Contribution to UniHub</label><textarea id={`fc-${fp.slot}`} name="contribution" className="input !min-h-16" defaultValue={fp.contribution ?? ''} /></div>
                <div><label className="label !text-sm" htmlFor={`fl-${fp.slot}`}>LinkedIn URL</label><input id={`fl-${fp.slot}`} name="linkedinUrl" type="url" className="input" defaultValue={fp.linkedin_url ?? ''} placeholder="https://www.linkedin.com/in/…" /></div>
                <div><label className="label !text-sm" htmlFor={`fa-${fp.slot}`}>Portrait alt text</label><input id={`fa-${fp.slot}`} name="altText" className="input" defaultValue={fp.alt_text ?? ''} /></div>
                <div className="flex flex-wrap gap-4 md:col-span-2">
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="consent" defaultChecked={fp.publication_consent} className="check" /> Written publication consent received</label>
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="publish" defaultChecked={fp.is_published} className="check" /> Publish on the About page</label>
                </div>
                <div className="md:col-span-2"><SubmitButton className="btn btn-secondary btn-sm">Save founder {fp.slot}</SubmitButton></div>
              </ActionForm>
            </div>
          ))}
        </div>
      </section>
      <section aria-labelledby="hack">
        <h2 id="hack" className="mb-2 text-xl">Hackathon story</h2>
        <p className="notice notice-warn mb-5">Do not enter award names, placings or certificates from memory. An award is published only when it is marked verified and has a source link (an official results page or certificate).</p>
        <div className="space-y-5">
          {hackathon.map((e) => <div key={e.id} className="panel panel-pad"><HackathonForm e={e} /></div>)}
          <div className="panel panel-pad"><h3 className="mb-3 text-lg">New entry</h3><HackathonForm /></div>
        </div>
      </section>
    </AdminShell>
  );
}
