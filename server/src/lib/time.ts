import { DateTime } from 'luxon';
import { env } from '../config/env.js';

const zone = env.SHOP_TIMEZONE;

/** Shop-local calendar day (YYYY-MM-DD) for an instant. */
export const shopDay = (at: Date) => DateTime.fromJSDate(at, { zone }).toISODate()!;

export const addDays = (day: string, n: number) => DateTime.fromISO(day, { zone }).plus({ days: n }).toISODate()!;

export const weekdayOf = (day: string) => DateTime.fromISO(day, { zone }).weekday;

/** Converts a shop-local day and wall-clock time ("09:30") to an instant. DST-aware. */
export const toInstant = (day: string, time: string) =>
  DateTime.fromISO(`${day}T${time.slice(0, 5)}`, { zone }).toJSDate();

export const shopTime = (at: Date) => DateTime.fromJSDate(at, { zone }).toFormat('HH:mm');

export const dayRange = (from: string, days: number) => ({
  start: toInstant(from, '00:00'),
  end: toInstant(addDays(from, days), '00:00'),
});

/** Monday of the week that contains the given day. */
export const weekStart = (day: string) => DateTime.fromISO(day, { zone }).startOf('week').toISODate()!;

export const formatLong = (at: Date) =>
  DateTime.fromJSDate(at, { zone }).setLocale('en-GB').toFormat("cccc, d LLLL 'at' HH:mm");
