import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { addDays, shopDay, toInstant, weekdayOf } from '../lib/time.js';
import { pool, row, run, transaction } from './pool.js';

/**
 * Fills an empty database with demo data. Pass --reset to wipe existing data first.
 * Appointment dates are relative to today, so a fresh seed always looks alive.
 */
const reset = process.argv.includes('--reset');

const SERVICES = [
  ['Haircut', 'Consultation, wash, cut and styling. Scissors, clippers or both.', 600, 60],
  ['Beard trim', 'Shape, line-up and hot towel, finished with oil.', 400, 30],
  ['Cut + beard', 'The full reset: haircut and beard in one sitting.', 900, 90],
  ['Buzz cut', 'One or two guard lengths, clean neckline, done.', 350, 30],
] as const;

const BARBERS = [
  {
    name: 'Danylo Marchuk',
    title: 'Head barber',
    bio: 'Classic scissor work and tapers that still look right a month later.',
    photo: '/barbers/danylo.svg',
    services: [1, 2, 3, 4],
    days: [1, 2, 3, 4, 5],
    shift: ['10:00', '19:00'],
  },
  {
    name: 'Marta Koval',
    title: 'Fade specialist',
    bio: 'Skin fades, sharp line-ups and textured crops.',
    photo: '/barbers/marta.svg',
    services: [1, 3, 4],
    days: [2, 3, 4, 5, 6],
    shift: ['11:00', '20:00'],
  },
  {
    name: 'Ostap Hrytsenko',
    title: 'Beard specialist',
    bio: 'Hot towels, straight razors and strong opinions about beard oil.',
    photo: '/barbers/ostap.svg',
    services: [1, 2, 3],
    days: [3, 4, 5, 6, 7],
    shift: ['09:00', '18:00'],
  },
];

const USERS = [
  ['Alex Demo', 'client@demo.com', '+380501112233', 'Client123!', 'client'],
  ['Shop Admin', 'admin@demo.com', '+380504445566', 'Admin123!', 'admin'],
  ['Max Rudenko', 'max@example.com', '+380671234567', 'Client123!', 'client'],
  ['Ivan Savchuk', 'ivan@example.com', '+380931234567', 'Client123!', 'client'],
  ['Oleh Bondar', 'oleh@example.com', '+380631234567', 'Client123!', 'client'],
  ['Petro Lysenko', 'petro@example.com', '+380991234567', 'Client123!', 'client'],
] as const;

/** A typical day: barber, service, start time, client. */
const DAY_PLAN = [
  [1, 1, '10:00', 3],
  [1, 2, '12:00', 4],
  [1, 3, '15:00', 5],
  [1, 4, '17:30', 6],
  [2, 1, '11:00', 5],
  [2, 3, '13:00', 4],
  [2, 4, '16:30', 3],
  [2, 1, '18:00', 4],
  [3, 2, '09:00', 5],
  [3, 1, '11:30', 6],
  [3, 3, '14:30', 3],
] as const;

async function seed() {
  if (!reset && (await row(pool, 'SELECT id FROM users LIMIT 1'))) {
    console.log('The database already has data. Run with --reset to wipe and reseed it.');
    return;
  }

  const users = await Promise.all(
    USERS.map(async ([name, email, phone, password, role], i) => [
      i + 1,
      name,
      email,
      phone,
      await bcrypt.hash(password, 12),
      role,
    ]),
  );

  const today = shopDay(new Date());
  const worksOn = (barber: number, day: string) => BARBERS[barber - 1]!.days.includes(weekdayOf(day));
  /** The closest day the barber works, counting from `offset` days away in the given direction. */
  const workday = (barber: number, offset: number, step: 1 | -1) => {
    let n = offset;
    while (!worksOn(barber, addDays(today, n))) n += step;
    return addDays(today, n);
  };

  const appointments: unknown[][] = [];
  const add = (client: number, barber: number, service: number, day: string, time: string, status: string) => {
    const start = toInstant(day, time);
    const [, , price, duration] = SERVICES[service - 1]!;
    appointments.push([client, barber, service, start, new Date(+start + duration * 60_000), price, status]);
  };

  for (let offset = -7; offset <= 6; offset++) {
    const day = addDays(today, offset);
    DAY_PLAN.forEach(([barber, service, time, client], i) => {
      if (!worksOn(barber, day) || (i + offset + 14) % 3 === 0) return;
      const roll = (i * 7 + offset + 14) % 11;
      const past = roll === 0 ? 'no_show' : roll === 1 ? 'cancelled' : 'completed';
      add(client, barber, service, day, time, toInstant(day, time) > new Date() ? 'confirmed' : past);
    });
  }

  // The demo client: two upcoming visits and some history.
  add(1, 1, 1, workday(1, 1, 1), '14:00', 'confirmed');
  add(1, 3, 2, workday(3, 8, 1), '16:00', 'confirmed');
  add(1, 1, 3, workday(1, -14, -1), '12:00', 'completed');
  add(1, 2, 1, workday(2, -30, -1), '17:00', 'completed');
  add(1, 3, 2, workday(3, -45, -1), '10:00', 'cancelled');

  await transaction(async (tx) => {
    for (const table of ['appointments', 'refresh_tokens', 'barbers', 'services', 'users']) {
      await run(tx, `DELETE FROM ${table}`);
    }
    await run(tx, 'INSERT INTO users (id, name, email, phone, password_hash, role) VALUES ?', [users]);
    await run(tx, 'INSERT INTO services (id, name, description, price, duration_min) VALUES ?', [
      SERVICES.map((s, i) => [i + 1, ...s]),
    ]);
    for (const [i, b] of BARBERS.entries()) {
      const id = i + 1;
      await run(tx, 'INSERT INTO barbers (id, name, title, bio, photo_url) VALUES (?)', [
        [id, b.name, b.title, b.bio, b.photo],
      ]);
      await run(tx, 'INSERT INTO barber_services (barber_id, service_id) VALUES ?', [b.services.map((s) => [id, s])]);
      await run(tx, 'INSERT INTO working_hours (barber_id, weekday, start_time, end_time) VALUES ?', [
        b.days.map((d) => [id, d, ...b.shift]),
      ]);
    }
    await run(
      tx,
      'INSERT INTO appointments (client_id, barber_id, service_id, starts_at, ends_at, price, status) VALUES ?',
      [appointments],
    );
  });

  console.log(`Seeded ${env.DB_NAME}. Demo logins:`);
  for (const [, email, , password, role] of USERS.slice(0, 2)) console.log(`  ${role}: ${email} / ${password}`);
}

seed().then(
  () => process.exit(0),
  (err) => {
    console.error('Seeding failed:', err);
    process.exit(1);
  },
);
