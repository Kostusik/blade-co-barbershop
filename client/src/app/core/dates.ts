import { SHOP } from './shop';

/**
 * Calendar days travel as "YYYY-MM-DD" strings in shop time. They are formatted in UTC
 * so that the visitor's own time zone can never shift them to a neighbouring day.
 */
const asUtc = (day: string) => new Date(`${day}T00:00:00Z`);
const dayFormat = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' });

const long = dayFormat({ weekday: 'long', day: 'numeric', month: 'long' });
const short = dayFormat({ weekday: 'short', day: 'numeric', month: 'short' });
const weekdayShort = dayFormat({ weekday: 'short' });
const month = dayFormat({ month: 'short' });

const shopDay = new Intl.DateTimeFormat('en-CA', { timeZone: SHOP.timeZone });
const shopTime = new Intl.DateTimeFormat('en-GB', { timeZone: SHOP.timeZone, hour: '2-digit', minute: '2-digit' });

export const dayOf = (instant: string | Date) => shopDay.format(new Date(instant));
export const timeOf = (instant: string | Date) => shopTime.format(new Date(instant));
export const today = () => dayOf(new Date());

export function addDays(day: string, n: number): string {
  const date = asUtc(day);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
}

/** ISO weekday: 1 = Monday … 7 = Sunday */
export const weekdayOf = (day: string) => asUtc(day).getUTCDay() || 7;
export const weekStart = (day: string) => addDays(day, 1 - weekdayOf(day));

export const formatDayLong = (day: string) => long.format(asUtc(day));
export const formatDayShort = (day: string) => short.format(asUtc(day));
export const formatWeekday = (day: string) => weekdayShort.format(asUtc(day));
export const formatMonth = (day: string) => month.format(asUtc(day));
export const dayNumber = (day: string) => Number(day.slice(8));

export function relativeDay(day: string): string {
  const now = today();
  if (day === now) return 'Today';
  if (day === addDays(now, 1)) return 'Tomorrow';
  return formatDayShort(day);
}

export const isDay = (value: string | undefined): value is string =>
  !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(asUtc(value).getTime());

export const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** [1,2,3,5] → "Mon–Wed, Fri" */
export function weekdayRanges(days: number[]): string {
  const runs: [number, number][] = [];
  for (const d of [...days].sort((a, b) => a - b)) {
    const last = runs.at(-1);
    if (last && last[1] === d - 1) last[1] = d;
    else runs.push([d, d]);
  }
  const name = (d: number) => WEEKDAYS[d - 1].slice(0, 3);
  return runs.map(([a, b]) => (a === b ? name(a) : `${name(a)}–${name(b)}`)).join(', ');
}
