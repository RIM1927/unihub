export function ServiceFields({ s }: { s?: { duration_minutes?: number | null; buffer_minutes?: number | null; requires_approval?: boolean | null; location_label?: string | null; is_online?: boolean | null } }) {
  return (
    <fieldset className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
      <legend className="label">Appointment details</legend>
      <div><label className="label" htmlFor="duration">Duration (minutes)</label><input id="duration" name="duration" type="number" min={10} max={480} step={5} className="input" defaultValue={s?.duration_minutes ?? 60} required /></div>
      <div><label className="label" htmlFor="buffer">Clean-up buffer after (minutes)</label><input id="buffer" name="buffer" type="number" min={0} max={120} step={5} className="input" defaultValue={s?.buffer_minutes ?? 0} /></div>
      <div className="sm:col-span-2"><label className="label" htmlFor="location">Where</label><input id="location" name="location" className="input" maxLength={120} defaultValue={s?.location_label ?? ''} placeholder="e.g. Hostel Block F common room" /></div>
      <label className="flex items-center gap-2"><input type="checkbox" className="check" name="requiresApproval" defaultChecked={!!s?.requires_approval} /> I approve each booking request</label>
      <label className="flex items-center gap-2"><input type="checkbox" className="check" name="isOnline" defaultChecked={!!s?.is_online} /> Held online</label>
    </fieldset>
  );
}
