import express, { Router } from 'express';
import { z } from 'zod';
import { pool, row, rows, run, transaction, type Db } from '../../db/pool.js';
import { badRequest, conflict, notFound } from '../../lib/errors.js';
import { shopDay, shopTime, weekdayOf } from '../../lib/time.js';
import { idParam, isoDay, parse } from '../../middleware/validate.js';
import { listBarbers } from '../catalog/repository.js';

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use the HH:MM format.');

const barberSchema = z.object({
  name: z.string().trim().min(2, 'Enter a name (at least 2 characters).').max(80, 'Use 80 characters or fewer.'),
  title: z.string().trim().min(2, 'Enter a job title.').max(80, 'Use 80 characters or fewer.'),
  bio: z.string().trim().max(300, 'Use 300 characters or fewer.').default(''),
  serviceIds: z.array(z.number().int().positive()).min(1, 'Choose at least one service.'),
  hours: z
    .array(
      z
        .object({ weekday: z.number().int().min(1).max(7), start: time, end: time })
        .refine((h) => h.start < h.end, 'Closing time must be after opening time.'),
    )
    .min(1, 'Choose at least one working day.')
    .refine((h) => new Set(h.map((x) => x.weekday)).size === h.length, 'Each weekday can be listed once.'),
  daysOff: z.array(isoDay).max(366).default([]),
});
type BarberInput = z.output<typeof barberSchema>;

async function saveSchedule(tx: Db, id: number, b: BarberInput) {
  const known = await rows<{ id: number }>(tx, 'SELECT id FROM services WHERE is_active AND id IN (?)', [b.serviceIds]);
  if (known.length !== new Set(b.serviceIds).size) {
    throw badRequest('One of the selected services no longer exists. Reload the page and try again.');
  }
  await run(tx, 'DELETE FROM barber_services WHERE barber_id = ?', [id]);
  await run(tx, 'INSERT INTO barber_services (barber_id, service_id) VALUES ?', [known.map((s) => [id, s.id])]);
  await run(tx, 'DELETE FROM working_hours WHERE barber_id = ?', [id]);
  await run(tx, 'INSERT INTO working_hours (barber_id, weekday, start_time, end_time) VALUES ?', [
    b.hours.map((h) => [id, h.weekday, h.start, h.end]),
  ]);
  await run(tx, 'DELETE FROM time_off WHERE barber_id = ? AND day >= ?', [id, shopDay(new Date())]);
  if (b.daysOff.length) {
    await run(tx, 'INSERT IGNORE INTO time_off (barber_id, day) VALUES ?', [b.daysOff.map((d) => [id, d])]);
  }
}

const upcoming = (db: Db, barberId: number) =>
  rows<{ startsAt: Date; endsAt: Date }>(
    db,
    `SELECT starts_at AS startsAt, ends_at AS endsAt FROM appointments
     WHERE barber_id = ? AND status = 'confirmed' AND starts_at > ?`,
    [barberId, new Date()],
  );

/** Same lock as the booking flow, so nobody books against the old schedule mid-update. */
async function lockBarber(tx: Db, id: number) {
  const found = await row(tx, 'SELECT id FROM barbers WHERE id = ? AND is_active FOR UPDATE', [id]);
  if (!found) throw notFound('This barber');
}

export const adminBarbersRouter = Router();

adminBarbersRouter.get('/', async (_req, res) => {
  const [barbers, off] = await Promise.all([
    listBarbers(pool),
    rows<{ barber_id: number; day: string }>(pool, 'SELECT barber_id, day FROM time_off WHERE day >= ? ORDER BY day', [
      shopDay(new Date()),
    ]),
  ]);
  res.json(barbers.map((b) => ({ ...b, daysOff: off.filter((o) => o.barber_id === b.id).map((o) => o.day) })));
});

adminBarbersRouter.post('/', async (req, res) => {
  const b = parse(barberSchema, req.body);
  const id = await transaction(async (tx) => {
    const { insertId } = await run(tx, 'INSERT INTO barbers (name, title, bio) VALUES (?, ?, ?)', [
      b.name,
      b.title,
      b.bio,
    ]);
    await saveSchedule(tx, insertId, b);
    return insertId;
  });
  res.status(201).json({ id, conflicts: 0 });
});

adminBarbersRouter.put('/:id', async (req, res) => {
  const id = idParam(req.params.id);
  const b = parse(barberSchema, req.body);
  const conflicts = await transaction(async (tx) => {
    await lockBarber(tx, id);
    await run(tx, 'UPDATE barbers SET name = ?, title = ?, bio = ? WHERE id = ?', [b.name, b.title, b.bio, id]);
    await saveSchedule(tx, id, b);

    // Existing bookings are kept; the admin is told how many no longer fit the schedule.
    return (await upcoming(tx, id)).filter((a) => {
      const day = shopDay(a.startsAt);
      const shift = b.hours.find((h) => h.weekday === weekdayOf(day));
      return !shift || b.daysOff.includes(day) || shopTime(a.startsAt) < shift.start || shopTime(a.endsAt) > shift.end;
    }).length;
  });
  res.json({ id, conflicts });
});

adminBarbersRouter.delete('/:id', async (req, res) => {
  const id = idParam(req.params.id);
  await transaction(async (tx) => {
    await lockBarber(tx, id);
    const count = (await upcoming(tx, id)).length;
    if (count) {
      throw conflict(
        `This barber still has ${count} upcoming ${count === 1 ? 'appointment' : 'appointments'}. Cancel them in the calendar first.`,
        'HAS_APPOINTMENTS',
      );
    }
    await run(tx, 'UPDATE barbers SET is_active = FALSE WHERE id = ?', [id]);
  });
  res.status(204).end();
});

/** Trusts the file contents, not the Content-Type header. */
function sniffImage(data: Buffer): string | null {
  if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (data.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return 'image/png';
  if (data.subarray(0, 4).toString() === 'RIFF' && data.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}

adminBarbersRouter.put('/:id/photo', express.raw({ type: 'image/*', limit: '1mb' }), async (req, res) => {
  const id = idParam(req.params.id);
  const mime = Buffer.isBuffer(req.body) ? sniffImage(req.body) : null;
  if (!mime) throw badRequest('Upload a JPG, PNG or WebP image.', 'BAD_IMAGE');

  const photoUrl = `/api/barbers/${id}/photo?v=${Date.now()}`;
  await transaction(async (tx) => {
    await lockBarber(tx, id);
    await run(tx, 'REPLACE INTO barber_photos (barber_id, mime, data) VALUES (?, ?, ?)', [id, mime, req.body]);
    await run(tx, 'UPDATE barbers SET photo_url = ? WHERE id = ?', [photoUrl, id]);
  });
  res.json({ photoUrl });
});
