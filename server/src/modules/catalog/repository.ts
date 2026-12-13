import { rows, type Db } from '../../db/pool.js';

export interface Service {
  id: number;
  name: string;
  description: string;
  price: number;
  durationMin: number;
}

export interface WorkingHours {
  weekday: number;
  start: string;
  end: string;
}

export interface Barber {
  id: number;
  name: string;
  title: string;
  bio: string;
  photoUrl: string | null;
  serviceIds: number[];
  /** Weekly schedule, ISO weekdays. A missing weekday is a day off. */
  hours: WorkingHours[];
}

export const listServices = (db: Db) =>
  rows<Service>(
    db,
    'SELECT id, name, description, price, duration_min AS durationMin FROM services WHERE is_active ORDER BY id',
  );

export async function listBarbers(db: Db): Promise<Barber[]> {
  const [barbers, links, hours] = await Promise.all([
    rows<Omit<Barber, 'serviceIds' | 'hours'>>(
      db,
      'SELECT id, name, title, bio, photo_url AS photoUrl FROM barbers WHERE is_active ORDER BY id',
    ),
    rows<{ barber_id: number; service_id: number }>(
      db,
      `SELECT bs.barber_id, bs.service_id FROM barber_services bs
       JOIN services s ON s.id = bs.service_id AND s.is_active ORDER BY bs.service_id`,
    ),
    rows<{ barber_id: number; weekday: number; start_time: string; end_time: string }>(
      db,
      'SELECT * FROM working_hours ORDER BY weekday',
    ),
  ]);
  return barbers.map((b) => ({
    ...b,
    serviceIds: links.filter((l) => l.barber_id === b.id).map((l) => l.service_id),
    hours: hours
      .filter((h) => h.barber_id === b.id)
      .map((h) => ({ weekday: h.weekday, start: h.start_time.slice(0, 5), end: h.end_time.slice(0, 5) })),
  }));
}
