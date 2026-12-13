import { ChangeDetectionStrategy, Component, computed, inject, input, resource, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Api } from '../../core/api';
import {
  addDays,
  dayOf,
  formatDayLong,
  formatDayShort,
  isDay,
  minutes,
  timeOf,
  today,
  weekStart,
} from '../../core/dates';
import type { AdminAppointment, Status } from '../../core/models';
import { Icon } from '../../ui/icon';
import { LoadError } from '../../ui/load-error';
import { StatusBadge } from '../../ui/status-badge';
import { AppointmentDialog } from './appointment-dialog';

interface Column {
  key: string | number;
  title: string;
  appointments: AdminAppointment[];
}

const PX_PER_MINUTE = 1.2;

const EVENT_STYLE: Record<Status, string> = {
  confirmed: 'border-lime bg-lime text-ink hover:bg-lime-soft',
  completed: 'border-line bg-raised text-bone hover:border-mute',
  cancelled: 'border-line border-dashed bg-ink text-mute hover:border-mute',
  no_show: 'border-danger bg-ink text-danger hover:bg-raised',
};

/** All barbers: one day, a column per barber. One barber: their week, a column per day. */
@Component({
  selector: 'app-calendar',
  imports: [AppointmentDialog, Icon, LoadError, StatusBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './calendar.html',
})
export class Calendar {
  private readonly api = inject(Api);
  private readonly router = inject(Router);

  // Query parameters
  readonly date = input<string>();
  readonly barber = input<string>();

  protected readonly barberId = computed(() => Number(this.barber()) || null);
  protected readonly day = computed(() => {
    const date = this.date();
    return isDay(date) ? date : today();
  });
  protected readonly from = computed(() => (this.barberId() ? weekStart(this.day()) : this.day()));
  protected readonly span = computed(() => (this.barberId() ? 7 : 1));
  protected readonly title = computed(() =>
    this.barberId()
      ? `${formatDayShort(this.from())} – ${formatDayShort(addDays(this.from(), 6))}`
      : formatDayLong(this.day()),
  );

  protected readonly barbers = resource({ loader: this.api.barbers });
  protected readonly appointments = resource({
    params: () => ({ from: this.from(), days: this.span(), barberId: this.barberId() }),
    loader: ({ params }) => this.api.appointments(params.from, params.days, params.barberId),
  });

  protected readonly showCancelled = signal(false);
  protected readonly open = signal<AdminAppointment | null>(null);

  private readonly visible = computed(() =>
    (this.appointments.hasValue() ? this.appointments.value() : []).filter(
      (a) => this.showCancelled() || a.status !== 'cancelled',
    ),
  );

  protected readonly columns = computed<Column[]>(() => {
    const all = this.visible();
    if (this.barberId()) {
      return Array.from({ length: 7 }, (_, i) => {
        const date = addDays(this.from(), i);
        return { key: date, title: formatDayShort(date), appointments: all.filter((a) => dayOf(a.startsAt) === date) };
      });
    }
    const barbers = this.barbers.hasValue() ? this.barbers.value() : [];
    // Archived barbers keep their column on days when they had visits.
    const archived = all.filter((a) => !barbers.some((b) => b.id === a.barberId));
    const people = new Map([
      ...barbers.map((b) => [b.id, b.name] as const),
      ...archived.map((a) => [a.barberId, a.barberName] as const),
    ]);
    return [...people].map(([id, name]) => ({
      key: id,
      title: name,
      appointments: all.filter((a) => a.barberId === id),
    }));
  });
  protected readonly isEmpty = computed(() => !this.visible().length);

  /** Whole hours that cover every shift and every visit on screen. */
  protected readonly hours = computed(() => {
    const shifts = this.barbers.hasValue() ? this.barbers.value().flatMap((b) => b.hours) : [];
    const starts = [...shifts.map((h) => h.start), ...this.visible().map((a) => timeOf(a.startsAt))];
    const ends = [...shifts.map((h) => h.end), ...this.visible().map((a) => timeOf(a.endsAt))];
    const first = Math.floor(Math.min(10 * 60, ...starts.map(minutes)) / 60);
    const last = Math.ceil(Math.max(18 * 60, ...ends.map(minutes)) / 60);
    return Array.from({ length: last - first }, (_, i) => first + i);
  });
  protected readonly hourHeight = 60 * PX_PER_MINUTE;
  protected readonly gridHeight = computed(() => this.hours().length * this.hourHeight);
  protected readonly top = (a: AdminAppointment) =>
    (minutes(timeOf(a.startsAt)) - this.hours()[0] * 60) * PX_PER_MINUTE;
  protected readonly height = (a: AdminAppointment) =>
    ((Date.parse(a.endsAt) - Date.parse(a.startsAt)) / 60_000) * PX_PER_MINUTE - 3;

  protected readonly eventStyle = EVENT_STYLE;
  protected readonly time = timeOf;
  protected readonly today = today;

  protected move(direction: 1 | -1) {
    this.go({ date: addDays(this.day(), direction * this.span()) });
  }

  protected go(queryParams: { date?: string; barber?: number | null }) {
    void this.router.navigate(['/admin/calendar'], { queryParams, queryParamsHandling: 'merge' });
  }

  protected pickDate(event: Event) {
    const { value } = event.target as HTMLInputElement;
    if (isDay(value)) this.go({ date: value });
  }
}
