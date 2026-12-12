import { studio } from '@/components/studio/context';
import { read } from '@/lib/db';
import { availability } from '@/server/studio-queries';
import { slotsFor } from '@/server/bookings';
import { addDays, formatDate, localDateOf, WEEKDAYS } from '@/lib/time';
import { PageHeader, EmptyState } from '@/components/ui';
import { ActionForm, ActionButton, SubmitButton } from '@/components/forms';
import { NoBusiness } from '@/components/studio/parts';
import { addBlockedAction, bookingSettingsAction, removeBlockedAction, saveHoursAction } from '@/actions/studio';

export const metadata = { title: 'Availability' };
const ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first

export default async function AvailabilityPage({ searchParams }: { searchParams: Promise<{ service?: string }> }) {
  const { service } = await searchParams;
  const { actor, biz } = await studio('/studio/availability');
  if (!biz) return <NoBusiness />;
  const av = await read({ userId: actor.id }, (db) => availability(db, biz.id));
  const preview = av.services.find((s) => s.id === service) ?? av.services.find((s) => s.status === 'active') ?? av.services[0];
  const today = localDateOf(new Date());
  const days = preview ? await read({ userId: actor.id }, async (db) => {
    const out: { date: string; labels: string[] }[] = [];
    for (let i = 0; i < 7; i++) {
      const d = addDays(today, i);
      out.push({ date: d, labels: (await slotsFor(db, preview.id, d)).map((s) => s.label) });
    }
    return out;
  }) : [];

  return (
    <div className="space-y-10">
      <PageHeader eyebrow="Appointments" title="Availability">
        Times are Malaysia time. Buyers can only book slots inside these hours, minus breaks, blocked dates and existing bookings.
      </PageHeader>

      <section className="panel panel-pad" aria-labelledby="wh">
        <h2 id="wh" className="mb-1 text-xl">Weekly working hours</h2>
        <p className="mb-4 text-sm text-muted">Up to two ranges per day plus one break. Leave a day empty if you are closed.</p>
        <ActionForm action={saveHoursAction}>
          <input type="hidden" name="businessId" value={biz.id} />
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Day</th><th>Range 1</th><th>Range 2</th><th>Break</th></tr></thead>
              <tbody>
                {ORDER.map((wd) => {
                  const hs = av.hours.filter((h) => h.weekday === wd);
                  const br = av.breaks.find((h) => h.weekday === wd);
                  return (
                    <tr key={wd}>
                      <th scope="row" className="!border-b !border-line !text-sm !normal-case !tracking-normal !text-ink">{WEEKDAYS[wd]}</th>
                      {[0, 1].map((i) => (
                        <td key={i}><TimeRange prefix={`h-${wd}-${i}`} day={WEEKDAYS[wd]} what={`range ${i + 1}`} s={hs[i]?.start} e={hs[i]?.end} /></td>
                      ))}
                      <td><TimeRange prefix={`b-${wd}`} day={WEEKDAYS[wd]} what="break" s={br?.start} e={br?.end} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <SubmitButton>Save working hours</SubmitButton>
        </ActionForm>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="panel panel-pad">
          <h2 className="mb-4 text-xl">Blocked dates</h2>
          {av.blocked.length === 0 ? <p className="mb-4 text-sm text-muted">No upcoming blocked dates.</p> : (
            <ul className="mb-4 divide-y divide-line">
              {av.blocked.map((b) => (
                <li key={b.id} className="flex items-center justify-between py-2">
                  <span>{formatDate(b.starts_on)}{b.ends_on !== b.starts_on && ` – ${formatDate(b.ends_on)}`}{b.note && <span className="text-muted"> · {b.note}</span>}</span>
                  <ActionButton action={removeBlockedAction} fields={{ businessId: biz.id, id: b.id }} label="Remove" className="btn btn-quiet" />
                </li>
              ))}
            </ul>
          )}
          <ActionForm action={addBlockedAction} className="grid gap-3 sm:grid-cols-2" resetOnSuccess>
            <input type="hidden" name="businessId" value={biz.id} />
            <div><label className="label" htmlFor="so">From</label><input id="so" name="startsOn" type="date" className="input" required min={today} /></div>
            <div><label className="label" htmlFor="eo">To</label><input id="eo" name="endsOn" type="date" className="input" min={today} /></div>
            <div className="sm:col-span-2"><label className="label" htmlFor="note">Note (private)</label><input id="note" name="note" className="input" maxLength={120} placeholder="e.g. Exams" /></div>
            <div><SubmitButton className="btn btn-secondary">Block dates</SubmitButton></div>
          </ActionForm>
        </div>
        <div className="panel panel-pad">
          <h2 className="mb-4 text-xl">Booking rules</h2>
          <ActionForm action={bookingSettingsAction}>
            <input type="hidden" name="businessId" value={biz.id} />
            <div><label className="label" htmlFor="mn">Minimum notice (minutes)</label><input id="mn" name="minNotice" type="number" min={0} max={10080} className="input" defaultValue={av.settings.min_notice_minutes} /></div>
            <div><label className="label" htmlFor="md">Bookable up to (days ahead)</label><input id="md" name="maxDays" type="number" min={1} max={120} className="input" defaultValue={av.settings.max_days_ahead} /></div>
            <div><label className="label" htmlFor="st">Start times every</label>
              <select id="st" name="step" className="input" defaultValue={String(av.settings.slot_step_minutes)}><option value="15">15 minutes</option><option value="30">30 minutes</option><option value="60">60 minutes</option></select></div>
            <SubmitButton className="btn btn-secondary">Save rules</SubmitButton>
          </ActionForm>
        </div>
      </section>

      <section aria-labelledby="pv">
        <h2 id="pv" className="mb-1 text-xl">What buyers will see — next 7 days</h2>
        {av.services.length === 0 ? <EmptyState title="No appointment services">Create an appointment service to preview bookable slots.</EmptyState> : (
          <>
            <form className="mb-4 flex flex-wrap items-end gap-2">
              <div><label className="label" htmlFor="svc">Service</label>
                <select id="svc" name="service" className="input" defaultValue={preview?.id}>{av.services.map((s) => <option key={s.id} value={s.id}>{s.title}{s.status !== 'active' ? ` (${s.status})` : ''}</option>)}</select></div>
              <button className="btn btn-secondary">Preview</button>
            </form>
            {preview && preview.status !== 'active' && <p className="notice notice-warn mb-4">This service is {preview.status}; buyers see no slots until it is published and your business is approved.</p>}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {days.map((d) => (
                <div key={d.date} className="border-t-2 border-navy pt-2">
                  <p className="font-semibold">{formatDate(d.date)}</p>
                  {d.labels.length === 0 ? <p className="text-sm text-muted">No slots</p> : <p className="text-sm tabular">{d.labels.join(' · ')}</p>}
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function TimeRange({ prefix, day, what, s, e }: { prefix: string; day: string; what: string; s?: string; e?: string }) {
  return (
    <div className="flex items-center gap-1">
      <label className="sr-only" htmlFor={`${prefix}-s`}>{day} {what} start</label>
      <input id={`${prefix}-s`} name={`${prefix}-s`} type="time" step={900} className="input !w-28 !px-2" defaultValue={s ?? ''} />
      <span aria-hidden="true">–</span>
      <label className="sr-only" htmlFor={`${prefix}-e`}>{day} {what} end</label>
      <input id={`${prefix}-e`} name={`${prefix}-e`} type="time" step={900} className="input !w-28 !px-2" defaultValue={e ?? ''} />
    </div>
  );
}
