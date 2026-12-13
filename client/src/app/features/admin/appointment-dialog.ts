import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { Api } from '../../core/api';
import { toApiError } from '../../core/api-error';
import { dayOf, formatDayLong, timeOf } from '../../core/dates';
import type { AdminAppointment, Status } from '../../core/models';
import { Toast } from '../../core/toast';
import { Icon } from '../../ui/icon';
import { Modal } from '../../ui/modal';
import { PricePipe } from '../../ui/price-pipe';
import { STATUS_LABEL } from '../../ui/status-badge';

@Component({
  selector: 'app-appointment-dialog',
  imports: [Icon, Modal, PricePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-modal [heading]="appointment().clientName" (closed)="closed.emit()">
      <p class="flex flex-wrap gap-x-5">
        <a class="link" [href]="'tel:' + appointment().clientPhone">{{ appointment().clientPhone }}</a>
        <a class="link min-w-0 break-all" [href]="'mailto:' + appointment().clientEmail">{{
          appointment().clientEmail
        }}</a>
      </p>
      <dl class="mt-3 grid grid-cols-[auto_1fr] gap-x-5 gap-y-2">
        <dt class="text-mute">When</dt>
        <dd>{{ day() }}, {{ time(appointment().startsAt) }}–{{ time(appointment().endsAt) }}</dd>
        <dt class="text-mute">Service</dt>
        <dd>{{ appointment().serviceName }}, {{ appointment().price | price }}</dd>
        <dt class="text-mute">Barber</dt>
        <dd>{{ appointment().barberName }}</dd>
      </dl>

      <fieldset class="mt-6">
        <legend class="mb-2 font-medium">Status</legend>
        <div class="grid grid-cols-2 gap-2">
          @for (option of options(); track option.status) {
            <button
              type="button"
              class="btn btn-sm border"
              [class]="
                option.status === appointment().status
                  ? 'border-lime bg-lime text-ink'
                  : 'border-line enabled:hover:border-lime'
              "
              [attr.aria-pressed]="option.status === appointment().status"
              [disabled]="pending() || option.tooEarly"
              (click)="set(option.status)"
            >
              @if (option.status === appointment().status) {
                <app-icon name="check" class="size-4" />
              }
              {{ option.label }}
            </button>
          }
        </div>
      </fieldset>
      @if (upcoming()) {
        <p class="mt-3 text-sm text-mute">
          Completed and no-show open up once the visit starts. The client gets an email if you cancel.
        </p>
      }
      @if (error()) {
        <p role="alert" class="notice mt-4">{{ error() }}</p>
      }
    </app-modal>
  `,
})
export class AppointmentDialog {
  private readonly api = inject(Api);
  private readonly toast = inject(Toast);

  readonly appointment = input.required<AdminAppointment>();
  readonly closed = output();
  readonly changed = output();

  protected readonly pending = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly time = timeOf;
  protected readonly day = computed(() => formatDayLong(dayOf(this.appointment().startsAt)));
  protected readonly upcoming = computed(() => new Date(this.appointment().startsAt) > new Date());
  protected readonly options = computed(() =>
    (Object.keys(STATUS_LABEL) as Status[]).map((status) => ({
      status,
      label: STATUS_LABEL[status],
      tooEarly: this.upcoming() && (status === 'completed' || status === 'no_show'),
    })),
  );

  protected async set(status: Status) {
    if (status === this.appointment().status) return;
    this.error.set(null);
    this.pending.set(true);
    try {
      await this.api.setStatus(this.appointment().id, status);
      this.toast.show(`${this.appointment().clientName}: ${STATUS_LABEL[status].toLowerCase()}`);
      this.changed.emit();
      this.closed.emit();
    } catch (err) {
      this.error.set(toApiError(err).message);
    } finally {
      this.pending.set(false);
    }
  }
}
