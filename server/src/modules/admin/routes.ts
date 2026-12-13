import { Router } from 'express';
import { z } from 'zod';
import { addDays, dayRange, shopDay, weekStart } from '../../lib/time.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { idParam, isoDay, parse } from '../../middleware/validate.js';
import { listAppointments, setStatus } from '../booking/service.js';
import { adminBarbersRouter } from './barbers.js';
import { adminServicesRouter } from './services.js';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole('admin'));
adminRouter.use('/services', adminServicesRouter);
adminRouter.use('/barbers', adminBarbersRouter);

adminRouter.get('/dashboard', async (_req, res) => {
  const today = shopDay(new Date());
  const monday = weekStart(today);
  const week = dayRange(monday, 7);
  const all = await listAppointments(week.start, week.end, null);
  const live = all.filter((a) => a.status !== 'cancelled');

  res.json({
    date: today,
    today: all.filter((a) => shopDay(a.startsAt) === today),
    weekCount: live.length,
    weekRevenue: live.filter((a) => a.status !== 'no_show').reduce((sum, a) => sum + a.price, 0),
    week: Array.from({ length: 7 }, (_, i) => {
      const date = addDays(monday, i);
      return { date, count: live.filter((a) => shopDay(a.startsAt) === date).length };
    }),
  });
});

const rangeSchema = z.object({
  from: isoDay,
  days: z.coerce.number().int().min(1).max(31).default(1),
  barberId: z.coerce.number().int().positive().optional(),
});

adminRouter.get('/appointments', async (req, res) => {
  const { from, days, barberId = null } = parse(rangeSchema, req.query);
  const { start, end } = dayRange(from, days);
  res.json(await listAppointments(start, end, barberId));
});

const statusSchema = z.object({
  status: z.enum(['confirmed', 'completed', 'cancelled', 'no_show'], 'Choose a valid status.'),
});

adminRouter.patch('/appointments/:id', async (req, res) => {
  const { status } = parse(statusSchema, req.body);
  res.json(await setStatus(idParam(req.params.id), status));
});
