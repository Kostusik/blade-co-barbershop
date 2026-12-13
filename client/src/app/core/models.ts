export type Role = 'client' | 'admin';

export interface User {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: Role;
}

export interface Service {
  id: number;
  name: string;
  description: string;
  price: number;
  durationMin: number;
}
export type ServiceInput = Omit<Service, 'id'>;

export interface WorkingHours {
  /** ISO weekday: 1 = Monday … 7 = Sunday */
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
  hours: WorkingHours[];
}

export interface AdminBarber extends Barber {
  daysOff: string[];
}
export type BarberInput = Omit<AdminBarber, 'id' | 'photoUrl'>;

export interface Slot {
  startsAt: string;
  time: string;
  barberIds: number[];
}

export interface DaySlots {
  date: string;
  slots: Slot[];
}

export interface NextSlot {
  date: string;
  time: string;
  service: Service;
  barber: Barber;
}

export type Status = 'confirmed' | 'completed' | 'cancelled' | 'no_show';

interface BaseAppointment {
  id: number;
  startsAt: string;
  endsAt: string;
  price: number;
  status: Status;
  serviceId: number;
  serviceName: string;
  barberId: number;
  barberName: string;
  barberPhotoUrl: string | null;
}

export interface ClientAppointment extends BaseAppointment {
  canCancel: boolean;
}

export interface AdminAppointment extends BaseAppointment {
  clientName: string;
  clientEmail: string;
  clientPhone: string;
}

export interface Dashboard {
  date: string;
  today: AdminAppointment[];
  weekCount: number;
  weekRevenue: number;
  week: { date: string; count: number }[];
}
