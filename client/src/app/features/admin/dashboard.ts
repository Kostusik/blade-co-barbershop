import { ChangeDetectionStrategy, Component, computed, inject, resource, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../../core/api';
import { dayNumber, formatDayLong, formatWeekday, timeOf } from '../../core/dates';
import type { AdminAppointment } from '../../core/models';
import { LoadError } from '../../ui/load-error';
import { PricePipe } from '../../ui/price-pipe';
import { StatusBadge } from '../../ui/status-badge';
import { AppointmentDialog } from './appointment-dialog';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, AppointmentDialog, LoadError, PricePipe, StatusBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (data.error(); as error) {
      <app-load-error [error]="error" (retry)="data.reload()" />
    } @else if (!data.hasValue()) {
      <div class="grid gap-4" aria-busy="true">
        <div class="skeleton h-16 max-w-sm"></div>
        <div class="skeleton h-32"></div>
        <div class="skeleton h-64"></div>
      </div>
    } @else {
      <h1 class="text-5xl">{{ formatDayLong(data.value().date) }}</h1>
      <p class="mt-3 text-lg">
        <strong>{{ liveToday() }}</strong> {{ liveToday() === 1 ? 'visit' : 'visits' }} today,
        <strong>{{ data.value().weekCount }}</strong> this week, worth {{ data.value().weekRevenue | price }}.
      </p>

      <h2 class="mt-10 text-3xl">This week</h2>
      <ul class="mt-4 grid grid-cols-7 gap-1.5 sm:gap-2">
        @for (day of data.value().week; track day.date) {
          <li>
            <a
              routerLink="/admin/calendar"
              [queryParams]="{ date: day.date }"
              class="flex flex-col items-center rounded-xl border bg-panel py-3 transition-colors hover:border-lime"
              [class]="day.date === data.value().date ? 'border-lime' : 'border-line'"
              [attr.aria-label]="formatDayLong(day.date) + ', ' + day.count + ' visits'"
            >
              <span class="text-xs text-mute sm:text-sm">{{ formatWeekday(day.date) }} {{ dayNumber(day.date) }}</span>
              <span class="display mt-1 text-3xl sm:text-5xl" [class.text-mute]="!day.count">{{ day.count }}</span>
            </a>
          </li>
        }
      </ul>

      <h2 class="mt-10 text-3xl">Today's visits</h2>
      <ul class="mt-4 border-t border-line">
        @for (a of data.value().today; track a.id) {
          <li class="border-b border-line">
            <button
              type="button"
              class="grid w-full grid-cols-[4rem_1fr_auto] items-center gap-x-3 py-3.5 text-left transition-colors hover:bg-panel sm:px-3"
              [class.opacity-60]="a.status === 'cancelled'"
              (click)="open.set(a)"
            >
              <span class="display text-2xl tabular-nums">{{ time(a.startsAt) }}</span>
              <span class="min-w-0">
                <span class="block truncate font-semibold">{{ a.clientName }}</span>
                <span class="block truncate text-mute">{{ a.serviceName }} with {{ a.barberName }}</span>
              </span>
              <app-status-badge [status]="a.status" />
            </button>
          </li>
        } @empty {
          <li class="border-b border-line py-6 text-mute">No visits today.</li>
        }
      </ul>
    }

    @if (open(); as appointment) {
      <app-appointment-dialog [appointment]="appointment" (closed)="open.set(null)" (changed)="data.reload()" />
    }
  `,
})
export class DashboardPage {
  private readonly api = inject(Api);
  protected readonly data = resource({ loader: this.api.dashboard });
  protected readonly open = signal<AdminAppointment | null>(null);
  protected readonly liveToday = computed(() =>
    this.data.hasValue() ? this.data.value().today.filter((a) => a.status !== 'cancelled').length : 0,
  );

  protected readonly time = timeOf;
  protected readonly dayNumber = dayNumber;
  protected readonly formatDayLong = formatDayLong;
  protected readonly formatWeekday = formatWeekday;
}
