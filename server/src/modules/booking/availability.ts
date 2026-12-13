import { env } from '../../config/env.js';
import { row, rows, type Db } from '../../db/pool.js';
import { notFound } from '../../lib/errors.js';
import { freeSlots, type Interval } from '../../lib/slots.js';
import { addDays, dayRange, shopDay, shopTime, toInstant, weekdayOf } from '../../lib/time.js';

export interface Slot {
  startsAt: Date;
  /** Shop-local wall-clock time, "HH:mm". */
  time: string;
  /** Barbers who are free at this time. */
  barberIds: number[];
}

export interface DaySlots {
  date: string;
  slots: Slot[];
}

interface Query {
  serviceId: number;
  /** null = any barber who offers the service */
  barberId: number | null;
  from: string;
  days: number;
  now?: Date;
}

export async function eligibleBarberIds(db: Db, serviceId: number, barberId: number | null): Promise<number[]> {
  const found = await rows<{ id: number }>(
    db,
    `SELECT b.id FROM barbers b
     JOIN barber_services bs ON bs.barber_id = b.id AND bs.service_id = ?
     WHERE b.is_active AND (? IS NULL OR b.id = ?) ORDER BY b.id`,
    [serviceId, barberId, barberId],
  );
  return found.map((b) => b.id);
}

export async function getActiveService(db: Db, id: number) {
  const service = await row<{ id: number; name: string; price: number; durationMin: number }>(
    db,
    'SELECT id, name, price, duration_min AS durationMin FROM services WHERE id = ? AND is_active',
    [id],
  );
  if (!service) throw notFound('This service');
  return service;
}

/** Free slots per day within the booking horizon. Shared by the public API and the booking transaction. */
export async function getAvailability(db: Db, query: Query): Promise<DaySlots[]> {
  const { serviceId, barberId, from, days, now = new Date() } = query;
  const service = await getActiveService(db, serviceId);
  const ids = await eligibleBarberIds(db, serviceId, barberId);

  const today = shopDay(now);
  const lastDay = addDays(today, env.BOOKING_HORIZON_DAYS - 1);
  const dates = Array.from({ length: days }, (_, i) => addDays(from, i)).filter((d) => d >= today && d <= lastDay);
  if (!ids.length || !dates.length) return dates.map((date) => ({ date, slots: [] }));

  const range = dayRange(dates[0]!, dates.length);
  const hours = await rows<{ barber_id: number; weekday: number; start_time: string; end_time: string }>(
    db,
    'SELECT * FROM working_hours WHERE barber_id IN (?)',
    [ids],
  );
  const off = await rows<{ barber_id: number; day: string }>(
    db,
    'SELECT barber_id, day FROM time_off WHERE barber_id IN (?) AND day BETWEEN ? AND ?',
    [ids, dates[0], dates.at(-1)],
  );
  const busy = await rows<Interval & { barber_id: number }>(
    db,
    `SELECT barber_id, starts_at AS start, ends_at AS end FROM appointments
     WHERE barber_id IN (?) AND status <> 'cancelled' AND starts_at < ? AND ends_at > ?`,
    [ids, range.end, range.start],
  );

  return dates.map((date) => {
    const byStart = new Map<number, Slot>();
    for (const id of ids) {
      const shift = hours.find((h) => h.barber_id === id && h.weekday === weekdayOf(date));
      const isOff = off.some((o) => o.barber_id === id && o.day === date);
      const starts = freeSlots({
        shift:
          shift && !isOff ? { start: toInstant(date, shift.start_time), end: toInstant(date, shift.end_time) } : null,
        busy: busy.filter((b) => b.barber_id === id),
        durationMin: service.durationMin,
        stepMin: env.SLOT_STEP_MIN,
        now,
      });
      for (const startsAt of starts) {
        const slot = byStart.get(startsAt.getTime());
        if (slot) slot.barberIds.push(id);
        else byStart.set(startsAt.getTime(), { startsAt, time: shopTime(startsAt), barberIds: [id] });
      }
    }
    return { date, slots: [...byStart.values()].sort((a, b) => +a.startsAt - +b.startsAt) };
  });
}
