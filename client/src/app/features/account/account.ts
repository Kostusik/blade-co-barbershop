import { ChangeDetectionStrategy, Component, computed, inject, resource, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Api } from '../../core/api';
import { toApiError } from '../../core/api-error';
import { Auth } from '../../core/auth';
import { dayOf, formatDayLong, formatDayShort, relativeDay, timeOf } from '../../core/dates';
import type { ClientAppointment } from '../../core/models';
import { SHOP } from '../../core/shop';
import { Toast } from '../../core/toast';
import { Avatar } from '../../ui/avatar';
import { Icon } from '../../ui/icon';
import { LoadError } from '../../ui/load-error';
import { Modal } from '../../ui/modal';
import { PricePipe } from '../../ui/price-pipe';
import { StatusBadge } from '../../ui/status-badge';

@Component({
  selector: 'app-account',
  imports: [RouterLink, Avatar, Icon, LoadError, Modal, PricePipe, StatusBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './account.html',
})
export class Account {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly toast = inject(Toast);

  protected readonly shop = SHOP;
  protected readonly firstName = computed(() => this.auth.user()?.name.split(' ')[0]);
  protected readonly appointments = resource({ loader: this.api.myAppointments });

  private readonly all = computed(() => (this.appointments.hasValue() ? this.appointments.value() : []));
  private readonly isUpcoming = (a: ClientAppointment) =>
    a.status === 'confirmed' && new Date(a.endsAt).getTime() > Date.now();
  protected readonly upcoming = computed(() => this.all().filter(this.isUpcoming));
  protected readonly past = computed(() =>
    this.all()
      .filter((a) => !this.isUpcoming(a))
      .reverse(),
  );

  protected readonly cancelling = signal<ClientAppointment | null>(null);
  protected readonly pending = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly time = timeOf;
  protected readonly relative = (a: ClientAppointment) => relativeDay(dayOf(a.startsAt));
  protected readonly long = (a: ClientAppointment) => formatDayLong(dayOf(a.startsAt));
  protected readonly short = (a: ClientAppointment) => `${formatDayShort(dayOf(a.startsAt))} ${a.startsAt.slice(0, 4)}`;

  protected ask(appointment: ClientAppointment) {
    this.error.set(null);
    this.cancelling.set(appointment);
  }

  protected async cancel(appointment: ClientAppointment) {
    this.pending.set(true);
    try {
      await this.api.cancel(appointment.id);
      this.cancelling.set(null);
      this.toast.show('Visit cancelled');
      this.appointments.reload();
    } catch (err) {
      this.error.set(toApiError(err).message);
    } finally {
      this.pending.set(false);
    }
  }

  protected async logout() {
    try {
      await this.auth.logout();
      await this.router.navigateByUrl('/');
    } catch (err) {
      this.toast.show(toApiError(err).message);
    }
  }
}
