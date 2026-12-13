import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { pool } from '../../db/pool.js';
import { shopDay } from '../../lib/time.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { idParam, isoDay, parse } from '../../middleware/validate.js';
import { listBarbers, listServices } from '../catalog/repository.js';
import { getAvailability } from './availability.js';
import { book, cancelByClient, clientView, listClientAppointments } from './service.js';

const id = z.coerce.number().int().positive();

const availabilitySchema = z.object({
  serviceId: id,
  barberId: id.optional(),
  from: isoDay,
  days: z.coerce.number().int().min(1).max(31).default(14),
});

const bookingSchema = z.object({
  serviceId: z.number('Choose a service.').int().positive(),
  barberId: z.number().int().positive().nullable().default(null),
  startsAt: z.iso.datetime('Choose a time.').transform((v) => new Date(v)),
});

export const availabilityRouter = Router();

availabilityRouter.get('/', async (req, res) => {
  const { barberId = null, ...query } = parse(availabilitySchema, req.query);
  res.json(await getAvailability(pool, { ...query, barberId }));
});

/** The nearest free chair for the shortest service. Powers the landing page. */
availabilityRouter.get('/next', async (_req, res) => {
  const [services, barbers] = await Promise.all([listServices(pool), listBarbers(pool)]);
  const service = services.sort((a, b) => a.durationMin - b.durationMin)[0];
  if (!service) return void res.json(null);

  const days = await getAvailability(pool, {
    serviceId: service.id,
    barberId: null,
    from: shopDay(new Date()),
    days: env.BOOKING_HORIZON_DAYS,
  });
  const day = days.find((d) => d.slots.length);
  const slot = day?.slots[0];
  const barber = barbers.find((b) => b.id === slot?.barberIds[0]);
  res.json(slot && day && barber ? { date: day.date, time: slot.time, service, barber } : null);
});

export const appointmentsRouter = Router();
appointmentsRouter.use(requireAuth, requireRole('client'));

appointmentsRouter.get('/', async (req, res) => {
  res.json((await listClientAppointments(req.user!.id)).map(clientView));
});

appointmentsRouter.post('/', async (req, res) => {
  const input = parse(bookingSchema, req.body);
  res.status(201).json(clientView(await book({ ...input, clientId: req.user!.id })));
});

appointmentsRouter.post('/:id/cancel', async (req, res) => {
  res.json(clientView(await cancelByClient(idParam(req.params.id), req.user!.id)));
});
