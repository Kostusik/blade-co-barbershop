import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type {
  AdminAppointment,
  AdminBarber,
  Barber,
  BarberInput,
  ClientAppointment,
  Dashboard,
  DaySlots,
  NextSlot,
  Service,
  ServiceInput,
  Status,
} from './models';

type Params = Record<string, string | number>;

@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);

  private readonly get = <T>(url: string, params: Params = {}) =>
    firstValueFrom(this.http.get<T>(`/api${url}`, { params }));
  private readonly post = <T>(url: string, body: unknown) => firstValueFrom(this.http.post<T>(`/api${url}`, body));
  private readonly put = <T>(url: string, body: unknown) => firstValueFrom(this.http.put<T>(`/api${url}`, body));
  private readonly patch = <T>(url: string, body: unknown) => firstValueFrom(this.http.patch<T>(`/api${url}`, body));
  private readonly remove = (url: string) => firstValueFrom(this.http.delete<void>(`/api${url}`));

  // Public
  readonly services = () => this.get<Service[]>('/services');
  readonly barbers = () => this.get<Barber[]>('/barbers');
  readonly nextSlot = () => this.get<NextSlot | null>('/availability/next');
  readonly availability = (serviceId: number, barberId: number | null, from: string, days: number) =>
    this.get<DaySlots[]>('/availability', { serviceId, from, days, ...(barberId && { barberId }) });

  // Client
  readonly myAppointments = () => this.get<ClientAppointment[]>('/appointments');
  readonly book = (input: { serviceId: number; barberId: number | null; startsAt: string }) =>
    this.post<ClientAppointment>('/appointments', input);
  readonly cancel = (id: number) => this.post<ClientAppointment>(`/appointments/${id}/cancel`, {});

  // Admin
  readonly dashboard = () => this.get<Dashboard>('/admin/dashboard');
  readonly appointments = (from: string, days: number, barberId: number | null) =>
    this.get<AdminAppointment[]>('/admin/appointments', { from, days, ...(barberId && { barberId }) });
  readonly setStatus = (id: number, status: Status) =>
    this.patch<AdminAppointment>(`/admin/appointments/${id}`, { status });

  readonly saveService = (id: number | null, input: ServiceInput) =>
    id ? this.put<Service>(`/admin/services/${id}`, input) : this.post<Service>('/admin/services', input);
  readonly deleteService = (id: number) => this.remove(`/admin/services/${id}`);

  readonly adminBarbers = () => this.get<AdminBarber[]>('/admin/barbers');
  readonly saveBarber = (id: number | null, input: BarberInput) => {
    type Saved = { id: number; conflicts: number };
    return id ? this.put<Saved>(`/admin/barbers/${id}`, input) : this.post<Saved>('/admin/barbers', input);
  };
  readonly deleteBarber = (id: number) => this.remove(`/admin/barbers/${id}`);
  readonly uploadPhoto = (id: number, photo: Blob) =>
    this.put<{ photoUrl: string }>(`/admin/barbers/${id}/photo`, photo);
}
