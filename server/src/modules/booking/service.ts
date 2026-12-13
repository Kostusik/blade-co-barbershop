import { env } from '../../config/env.js';
import { isDuplicate, pool, row, rows, run, transaction, type Db } from '../../db/pool.js';
import { badRequest, conflict, notFound } from '../../lib/errors.js';
import { sendBookingConfirmation, sendCancellation, type AppointmentMail } from '../../lib/mailer.js';
import { dayRange, shopDay } from '../../lib/time.js';
import { eligibleBarberIds, getActiveService, getAvailability } from './availability.js';

export type Status = 'confirmed' | 'completed' | 'cancelled' | 'no_show';

export interface Appointment {
  id: number;
  startsAt: Date;
  endsAt: Date;
  price: number;
  status: Status;
  serviceId: number;
  serviceName: string;
  barberId: number;
  barberName: string;
  barberPhotoUrl: string | null;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
}

const SELECT = `
  SELECT a.id, a.starts_at AS startsAt, a.ends_at AS endsAt, a.price, a.status,
         s.id AS serviceId, s.name AS serviceName,
         b.id AS barberId, b.name AS barberName, b.photo_url AS barberPhotoUrl,
         u.name AS clientName, u.email AS clientEmail, u.phone AS clientPhone
  FROM appointments a
  JOIN services s ON s.id = a.service_id
  JOIN barbers b ON b.id = a.barber_id
  JOIN users u ON u.id = a.client_id`;

const slotTaken = () => conflict('This time was just taken. Please pick another one.', 'SLOT_TAKEN');

/** Serialises every booking change for these barbers until the transaction ends. */
const lockBarbers = (tx: Db, ids: number[]) =>
  rows(tx, 'SELECT id FROM barbers WHERE id IN (?) ORDER BY id FOR UPDATE', [ids]);

const toMail = (a: Appointment): AppointmentMail => ({
  to: a.clientEmail,
  clientName: a.clientName,
  serviceName: a.serviceName,
  barberName: a.barberName,
  startsAt: a.startsAt,
  durationMin: (a.endsAt.getTime() - a.startsAt.getTime()) / 60_000,
  price: a.price,
});

const canCancel = (a: Pick<Appointment, 'status' | 'startsAt'>) =>
  a.status === 'confirmed' && a.startsAt.getTime() - Date.now() >= env.CANCEL_WINDOW_HOURS * 3600_000;

async function getAppointment(id: number, db: Db = pool) {
  const found = await row<Appointment>(db, `${SELECT} WHERE a.id = ?`, [id]);
  if (!found) throw notFound('This appointment');
  return found;
}

/** The client already knows their own contact details, so they are left out. */
export function clientView(a: Appointment) {
  const { clientName: _n, clientEmail: _e, clientPhone: _p, ...rest } = a;
  return { ...rest, canCancel: canCancel(a) };
}

export const listClientAppointments = (clientId: number) =>
  rows<Appointment>(pool, `${SELECT} WHERE a.client_id = ? ORDER BY a.starts_at`, [clientId]);

export const listAppointments = (from: Date, to: Date, barberId: number | null) =>
  rows<Appointment>(
    pool,
    `${SELECT} WHERE a.starts_at >= ? AND a.starts_at < ? AND (? IS NULL OR a.barber_id = ?) ORDER BY a.starts_at, b.id`,
    [from, to, barberId, barberId],
  );

interface BookingInput {
  clientId: number;
  serviceId: number;
  barberId: number | null;
  startsAt: Date;
}

export async function book({ clientId, serviceId, barberId, startsAt }: BookingInput): Promise<Appointment> {
  if (startsAt <= new Date()) throw badRequest('This time has already passed. Please pick a later one.', 'IN_PAST');

  const id = await transaction(async (tx) => {
    // Lock order is always client, then barbers by id, so two bookings cannot deadlock each other.
    await row(tx, 'SELECT id FROM users WHERE id = ? FOR UPDATE', [clientId]);
    const service = await getActiveService(tx, serviceId);
    const candidates = await eligibleBarberIds(tx, serviceId, barberId);
    if (!candidates.length) throw badRequest('This barber does not offer the selected service.', 'NOT_OFFERED');
    await lockBarbers(tx, candidates);

    // Recomputed under the lock, with the same code that produced the slots the client saw.
    const date = shopDay(startsAt);
    const [day] = await getAvailability(tx, { serviceId, barberId, from: date, days: 1 });
    const free =
      day?.slots
        .find((s) => s.startsAt.getTime() === startsAt.getTime())
        ?.barberIds.filter((b) => candidates.includes(b)) ?? [];
    if (!free.length) throw slotTaken();

    const endsAt = new Date(startsAt.getTime() + service.durationMin * 60_000);
    const clash = await row(
      tx,
      `SELECT id FROM appointments
       WHERE client_id = ? AND status = 'confirmed' AND starts_at < ? AND ends_at > ? LIMIT 1`,
      [clientId, endsAt, startsAt],
    );
    if (clash) throw conflict('You already have an appointment at this time.', 'CLIENT_BUSY');

    const { insertId } = await run(
      tx,
      'INSERT INTO appointments (client_id, barber_id, service_id, starts_at, ends_at, price) VALUES (?, ?, ?, ?, ?, ?)',
      [clientId, await leastBusy(tx, free, date), serviceId, startsAt, endsAt, service.price],
    );
    return insertId;
  }).catch((err) => {
    throw isDuplicate(err) ? slotTaken() : err;
  });

  const appointment = await getAppointment(id);
  void sendBookingConfirmation(toMail(appointment));
  return appointment;
}

/** "Any barber" goes to whoever has the fewest bookings that day. */
async function leastBusy(tx: Db, ids: number[], date: string): Promise<number> {
  if (ids.length === 1) return ids[0]!;
  const { start, end } = dayRange(date, 1);
  const best = await row<{ id: number }>(
    tx,
    `SELECT b.id FROM barbers b
     LEFT JOIN appointments a
       ON a.barber_id = b.id AND a.status <> 'cancelled' AND a.starts_at >= ? AND a.starts_at < ?
     WHERE b.id IN (?) GROUP BY b.id ORDER BY COUNT(a.id), b.id LIMIT 1`,
    [start, end, ids],
  );
  return best!.id;
}

export async function cancelByClient(id: number, clientId: number): Promise<Appointment> {
  const appointment = await transaction(async (tx) => {
    const owned = await row<{ status: Status; startsAt: Date }>(
      tx,
      'SELECT status, starts_at AS startsAt FROM appointments WHERE id = ? AND client_id = ? FOR UPDATE',
      [id, clientId],
    );
    if (!owned) throw notFound('This appointment');
    if (owned.status !== 'confirmed') throw conflict('This appointment can no longer be cancelled.', 'NOT_CANCELLABLE');
    if (!canCancel(owned)) {
      throw conflict(
        `Online cancellation closes ${env.CANCEL_WINDOW_HOURS} hours before the visit. Please call the shop.`,
        'TOO_LATE',
      );
    }
    await run(tx, `UPDATE appointments SET status = 'cancelled' WHERE id = ?`, [id]);
    return getAppointment(id, tx);
  });
  void sendCancellation(toMail(appointment));
  return appointment;
}

export async function setStatus(id: number, status: Status): Promise<Appointment> {
  const { barberId } = await getAppointment(id);
  const { before, after } = await transaction(async (tx) => {
    await lockBarbers(tx, [barberId]);
    const before = await getAppointment(id, tx);

    if ((status === 'completed' || status === 'no_show') && before.startsAt > new Date()) {
      throw conflict('This visit has not started yet, so it can only be confirmed or cancelled.', 'NOT_STARTED');
    }
    if (before.status === 'cancelled' && status !== 'cancelled') {
      const clash = await row(
        tx,
        `SELECT id FROM appointments
         WHERE barber_id = ? AND id <> ? AND status <> 'cancelled' AND starts_at < ? AND ends_at > ? LIMIT 1`,
        [barberId, id, before.endsAt, before.startsAt],
      );
      if (clash) throw conflict('Someone else has booked this time since it was cancelled.', 'SLOT_TAKEN');
    }
    await run(tx, 'UPDATE appointments SET status = ? WHERE id = ?', [status, id]);
    return { before, after: { ...before, status } };
  });

  if (before.status !== 'cancelled' && status === 'cancelled' && after.startsAt > new Date()) {
    void sendCancellation(toMail(after));
  }
  return after;
}
