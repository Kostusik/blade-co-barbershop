import { Router } from 'express';
import { z } from 'zod';
import { pool, run } from '../../db/pool.js';
import { notFound } from '../../lib/errors.js';
import { idParam, parse } from '../../middleware/validate.js';

const serviceSchema = z.object({
  name: z.string().trim().min(2, 'Enter a name (at least 2 characters).').max(80, 'Use 80 characters or fewer.'),
  description: z.string().trim().max(300, 'Use 300 characters or fewer.').default(''),
  price: z.number('Enter a price.').min(0, 'The price cannot be negative.').max(100_000, 'This price is too high.'),
  durationMin: z
    .number('Enter a duration.')
    .int('Use whole minutes.')
    .min(5, 'At least 5 minutes.')
    .max(480, 'At most 480 minutes.'),
});

export const adminServicesRouter = Router();

adminServicesRouter.post('/', async (req, res) => {
  const s = parse(serviceSchema, req.body);
  const { insertId } = await run(
    pool,
    'INSERT INTO services (name, description, price, duration_min) VALUES (?, ?, ?, ?)',
    [s.name, s.description, s.price, s.durationMin],
  );
  res.status(201).json({ id: insertId, ...s });
});

adminServicesRouter.put('/:id', async (req, res) => {
  const id = idParam(req.params.id);
  const s = parse(serviceSchema, req.body);
  const { affectedRows } = await run(
    pool,
    'UPDATE services SET name = ?, description = ?, price = ?, duration_min = ? WHERE id = ? AND is_active',
    [s.name, s.description, s.price, s.durationMin, id],
  );
  if (!affectedRows) throw notFound('This service');
  res.json({ id, ...s });
});

// Soft delete: past and upcoming appointments keep pointing at the service.
adminServicesRouter.delete('/:id', async (req, res) => {
  const { affectedRows } = await run(pool, 'UPDATE services SET is_active = FALSE WHERE id = ? AND is_active', [
    idParam(req.params.id),
  ]);
  if (!affectedRows) throw notFound('This service');
  res.status(204).end();
});
