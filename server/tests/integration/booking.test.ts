import bcrypt from 'bcrypt';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { migrate } from '../../src/db/migrate.js';
import { pool, rows, run } from '../../src/db/pool.js';
import { addDays, shopDay, toInstant } from '../../src/lib/time.js';
import { signAccessToken } from '../../src/modules/auth/tokens.js';

const app = createApp();
const tomorrow = addDays(shopDay(new Date()), 1);
const admin = `Bearer ${signAccessToken(1, 'admin')}`;
const client = (n: number) => `Bearer ${signAccessToken(n + 1, 'client')}`;

const bookAs = (n: number, time: string, barberId: number | null, day = tomorrow) =>
  request(app)
    .post('/api/appointments')
    .set('Authorization', client(n))
    .send({ serviceId: 1, barberId, startsAt: toInstant(day, time).toISOString() });

beforeAll(async () => {
  await migrate();
  for (const table of ['appointments', 'barbers', 'services', 'users']) await run(pool, `DELETE FROM ${table}`);

  const hash = await bcrypt.hash('Passw0rd', 4);
  const users = Array.from({ length: 13 }, (_, i) => [
    i + 1,
    `User ${i + 1}`,
    `user${i + 1}@example.com`,
    '+380500000000',
    hash,
    i === 0 ? 'admin' : 'client',
  ]);
  await run(pool, 'INSERT INTO users (id, name, email, phone, password_hash, role) VALUES ?', [users]);
  await run(pool, `INSERT INTO services (id, name, price, duration_min) VALUES (1, 'Haircut', 600, 60)`);
  await run(pool, `INSERT INTO barbers (id, name) VALUES (1, 'A'), (2, 'B')`);
  await run(pool, 'INSERT INTO barber_services VALUES (1, 1), (2, 1)');
  const hours = [1, 2].flatMap((b) => [1, 2, 3, 4, 5, 6, 7].map((d) => [b, d, '10:00', '18:00']));
  await run(pool, 'INSERT INTO working_hours VALUES ?', [hours]);
});

beforeEach(async () => {
  await run(pool, 'DELETE FROM appointments');
  await run(pool, 'DELETE FROM time_off');
});
afterAll(() => pool.end());

describe('booking', () => {
  it('gives a contested slot to exactly one of ten simultaneous clients', async () => {
    const results = await Promise.all(Array.from({ length: 10 }, (_, i) => bookAs(i + 1, '12:00', 1)));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409 && r.body.error.code === 'SLOT_TAKEN')).toHaveLength(9);
    expect(await rows(pool, 'SELECT id FROM appointments')).toHaveLength(1);
  });

  it('blocks simultaneous bookings that overlap without sharing a start time', async () => {
    const results = await Promise.all([bookAs(1, '12:00', 1), bookAs(2, '12:30', 1), bookAs(3, '11:30', 1)]);
    const ok = results.filter((r) => r.status === 201).length;
    // 11:30 and 12:30 can coexist, 12:00 clashes with both.
    expect(ok).toBeLessThanOrEqual(2);
    const saved = await rows<{ s: Date; e: Date }>(
      pool,
      'SELECT starts_at AS s, ends_at AS e FROM appointments ORDER BY starts_at',
    );
    for (let i = 1; i < saved.length; i++) expect(+saved[i]!.s).toBeGreaterThanOrEqual(+saved[i - 1]!.e);
  });

  it('spreads "any barber" bookings and stops when every chair is full', async () => {
    const results = await Promise.all([1, 2, 3].map((n) => bookAs(n, '12:00', null)));
    expect(results.map((r) => r.status).sort()).toEqual([201, 201, 409]);
    const used = await rows<{ barber_id: number }>(pool, 'SELECT barber_id FROM appointments ORDER BY barber_id');
    expect(used.map((u) => u.barber_id)).toEqual([1, 2]);
  });

  it('does not let one client double-book themselves', async () => {
    expect((await bookAs(1, '12:00', 1)).status).toBe(201);
    const second = await bookAs(1, '12:30', 2);
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('CLIENT_BUSY');
  });

  it('rejects the past, off-grid times, closed hours and days off', async () => {
    expect((await bookAs(1, '12:00', 1, addDays(tomorrow, -2))).body.error.code).toBe('IN_PAST');
    expect((await bookAs(1, '12:10', 1)).status).toBe(409);
    expect((await bookAs(1, '17:30', 1)).status).toBe(409);
    await run(pool, 'INSERT INTO time_off VALUES (1, ?)', [tomorrow]);
    expect((await bookAs(1, '12:00', 1)).status).toBe(409);
  });

  it('frees the slot after cancellation', async () => {
    const { body } = await bookAs(1, '12:00', 1);
    const cancelled = await request(app).post(`/api/appointments/${body.id}/cancel`).set('Authorization', client(1));
    expect(cancelled.body.status).toBe('cancelled');
    expect((await bookAs(2, '12:00', 1)).status).toBe(201);
    // The admin cannot revive the cancelled booking on top of the new one.
    const revive = await request(app)
      .patch(`/api/admin/appointments/${body.id}`)
      .set('Authorization', admin)
      .send({ status: 'confirmed' });
    expect(revive.status).toBe(409);
  });

  it('refuses to cancel less than two hours before the visit', async () => {
    const insert = (minutes: number) => {
      const start = new Date(Date.now() + minutes * 60_000);
      return run(
        pool,
        'INSERT INTO appointments (client_id, barber_id, service_id, starts_at, ends_at, price) VALUES (2, 1, 1, ?, ?, 600)',
        [start, new Date(+start + 3600_000)],
      );
    };
    const cancel = (id: number) => request(app).post(`/api/appointments/${id}/cancel`).set('Authorization', client(1));

    const late = await cancel((await insert(115)).insertId);
    expect(late.body.error.code).toBe('TOO_LATE');
    expect((await cancel((await insert(240)).insertId)).status).toBe(200);
  });
});

describe('access control', () => {
  it('keeps guests and clients out of protected routes', async () => {
    expect((await request(app).get('/api/appointments')).status).toBe(401);
    expect((await request(app).get('/api/admin/dashboard')).status).toBe(401);
    expect((await request(app).get('/api/admin/dashboard').set('Authorization', client(1))).status).toBe(403);
    expect((await request(app).get('/api/admin/dashboard').set('Authorization', admin)).status).toBe(200);
  });

  it("hides other clients' appointments", async () => {
    const { body } = await bookAs(1, '12:00', 1);
    const res = await request(app).post(`/api/appointments/${body.id}/cancel`).set('Authorization', client(2));
    expect(res.status).toBe(404);
  });
});

describe('sessions', () => {
  const cookieOf = (res: request.Response) => (res.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
  const refresh = (cookie: string) => request(app).post('/api/auth/refresh').set('Cookie', cookie);

  it('registers with validation, rotates the refresh token and ends all sessions on replay', async () => {
    const bad = await request(app)
      .post('/api/auth/register')
      .send({ name: 'A', email: 'x', phone: '1', password: 'a' });
    expect(bad.status).toBe(422);
    expect(Object.keys(bad.body.error.fields)).toEqual(['name', 'email', 'phone', 'password']);

    const email = `new${Date.now()}@example.com`;
    const good = { name: 'New Client', email, phone: '+380 50 111 22 33', password: 'Passw0rd' };
    const first = await request(app).post('/api/auth/register').send(good);
    expect(first.status).toBe(201);
    expect((await request(app).post('/api/auth/register').send(good)).status).toBe(409);

    const second = await refresh(cookieOf(first));
    expect(second.status).toBe(200);

    await run(
      pool,
      'UPDATE refresh_tokens SET rotated_at = rotated_at - INTERVAL 5 MINUTE WHERE rotated_at IS NOT NULL',
    );
    expect((await refresh(cookieOf(first))).status).toBe(401);
    expect((await refresh(cookieOf(second))).status).toBe(401);
  });

  it('logs out', async () => {
    const login = await request(app).post('/api/auth/login').send({ email: 'user2@example.com', password: 'Passw0rd' });
    const cookie = cookieOf(login);
    expect((await request(app).post('/api/auth/logout').set('Cookie', cookie)).status).toBe(204);
    expect((await refresh(cookie)).status).toBe(401);
  });
});
