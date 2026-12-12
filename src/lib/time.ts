// Malaysia observes UTC+08:00 all year (no daylight saving). We still format through Intl with the
// IANA zone so display is correct regardless of server timezone.
export const TZ = 'Asia/Kuala_Lumpur';
const OFFSET_MIN = 8 * 60;

const dtf = new Intl.DateTimeFormat('en-MY', {
  timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
});
const df = new Intl.DateTimeFormat('en-MY', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const tf = new Intl.DateTimeFormat('en-MY', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });

export const formatDateTime = (d: Date | string) => dtf.format(new Date(d));
export const formatDate = (d: Date | string) => df.format(new Date(d));
export const formatTime = (d: Date | string) => tf.format(new Date(d));

/** 'YYYY-MM-DD' of an instant in Malaysia time. */
export function localDateOf(d: Date): string {
  const shifted = new Date(d.getTime() + OFFSET_MIN * 60_000);
  return shifted.toISOString().slice(0, 10);
}

/** Weekday (0=Sunday) of a local date string. */
export function weekdayOf(localDate: string): number {
  return new Date(`${localDate}T00:00:00Z`).getUTCDay();
}

/** Convert local date + 'HH:MM' (Malaysia wall time) to a UTC instant. */
export function localToUtc(localDate: string, hhmm: string): Date {
  const [h, m] = hhmm.split(':').map(Number);
  const base = Date.parse(`${localDate}T00:00:00Z`);
  return new Date(base + (h * 60 + m - OFFSET_MIN) * 60_000);
}

export function addDays(localDate: string, n: number): string {
  const d = new Date(`${localDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function minutesOf(hhmm: string): number {
  const [h, m] = hhmm.slice(0, 5).split(':').map(Number);
  return h * 60 + m;
}

export function hhmmOf(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Request-time clock for server components (one call per render; keeps components lint-pure). */
export const nowMs = () => Date.now();
