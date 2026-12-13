import { Router } from 'express';
import { pool, row } from '../../db/pool.js';
import { notFound } from '../../lib/errors.js';
import { idParam } from '../../middleware/validate.js';
import { listBarbers, listServices } from './repository.js';

export const catalogRouter = Router();

catalogRouter.get('/services', async (_req, res) => {
  res.json(await listServices(pool));
});

catalogRouter.get('/barbers', async (_req, res) => {
  res.json(await listBarbers(pool));
});

catalogRouter.get('/barbers/:id/photo', async (req, res) => {
  const photo = await row<{ mime: string; data: Buffer }>(
    pool,
    'SELECT mime, data FROM barber_photos WHERE barber_id = ?',
    [idParam(req.params.id)],
  );
  if (!photo) throw notFound('The photo');
  // photo_url carries a version query, so the response can be cached for good.
  res.set('Cache-Control', 'public, max-age=31536000, immutable').type(photo.mime).send(photo.data);
});
