// Pure slot generation (no I/O). All wall-clock inputs are Malaysia local time; outputs are UTC instants.
import { localToUtc, minutesOf, weekdayOf, localDateOf, addDays, hhmmOf } from '@/lib/time';

export interface Range { weekday: number; start: string; end: string }
export interface SlotInput {
  date: string;                 // local YYYY-MM-DD
  now: Date;
  hours: Range[];               // working hours
  breaks: Range[];
  blocked: { startsOn: string; endsOn: string }[];
  busy: { start: Date; end: Date }[];   // existing active bookings (end includes buffer)
  durationMinutes: number;
  bufferMinutes: number;
  stepMinutes: number;
  minNoticeMinutes: number;
  maxDaysAhead: number;
}
export interface Slot { start: Date; end: Date; label: string }

export function generateSlots(i: SlotInput): Slot[] {
  const today = localDateOf(i.now);
  if (i.date < today || i.date > addDays(today, i.maxDaysAhead)) return [];
  if (i.blocked.some((b) => i.date >= b.startsOn && i.date <= b.endsOn)) return [];
  const wd = weekdayOf(i.date);
  const earliest = i.now.getTime() + i.minNoticeMinutes * 60_000;
  const occupied = i.durationMinutes + i.bufferMinutes;
  const dayBreaks = i.breaks.filter((b) => b.weekday === wd).map((b) => [minutesOf(b.start), minutesOf(b.end)] as const);
  const out: Slot[] = [];
  const seen = new Set<number>();
  for (const h of i.hours.filter((x) => x.weekday === wd)) {
    const open = minutesOf(h.start), close = minutesOf(h.end);
    for (let m = open; m + i.durationMinutes <= close; m += i.stepMinutes) {
      const serviceEnd = m + i.durationMinutes;
      if (dayBreaks.some(([bs, be]) => m < be && serviceEnd > bs)) continue;
      const start = localToUtc(i.date, hhmmOf(m));
      const end = new Date(start.getTime() + i.durationMinutes * 60_000);
      const blockEnd = new Date(start.getTime() + occupied * 60_000);
      if (start.getTime() < earliest) continue;
      if (i.busy.some((b) => start < b.end && blockEnd > b.start)) continue;
      if (seen.has(start.getTime())) continue;
      seen.add(start.getTime());
      out.push({ start, end, label: hhmmOf(m) });
    }
  }
  return out.sort((a, b) => a.start.getTime() - b.start.getTime());
}
