import { ChangeDetectionStrategy, Component, inject, resource, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../../core/api';
import { toApiError } from '../../core/api-error';
import { formatDayShort, weekdayRanges } from '../../core/dates';
import type { AdminBarber } from '../../core/models';
import { Toast } from '../../core/toast';
import { Avatar } from '../../ui/avatar';
import { Icon } from '../../ui/icon';
import { LoadError } from '../../ui/load-error';
import { Modal } from '../../ui/modal';

@Component({
  selector: 'app-barbers',
  imports: [RouterLink, Avatar, Icon, LoadError, Modal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex items-center justify-between gap-4">
      <h1 class="text-5xl">Barbers</h1>
      <a routerLink="/admin/barbers/new" class="btn btn-primary"><app-icon name="plus" /> Add barber</a>
    </div>

    @if (barbers.error(); as error) {
      <app-load-error class="mt-8 block" [error]="error" (retry)="barbers.reload()" />
    } @else if (!barbers.hasValue()) {
      <div class="skeleton mt-8 h-72" aria-busy="true"></div>
    } @else {
      <ul class="mt-8 border-t border-line">
        @for (barber of barbers.value(); track barber.id) {
          <li class="flex items-center gap-4 border-b border-line py-4">
            <app-avatar class="size-16 rounded-lg text-2xl" [name]="barber.name" [src]="barber.photoUrl" />
            <div class="min-w-0 flex-1">
              <p class="display text-2xl">{{ barber.name }}</p>
              <p class="mt-1 text-mute">{{ barber.title }}, {{ workingDays(barber) }}</p>
              @if (barber.daysOff.length) {
                <p class="text-sm text-mute">Off: {{ daysOff(barber) }}</p>
              }
            </div>
            <div class="flex shrink-0 gap-2">
              <a
                [routerLink]="['/admin/barbers', barber.id]"
                class="btn btn-sm btn-quiet px-3"
                [attr.aria-label]="'Edit ' + barber.name"
              >
                <app-icon name="pencil" />
              </a>
              <button
                type="button"
                class="btn btn-sm btn-quiet px-3"
                [attr.aria-label]="'Delete ' + barber.name"
                (click)="ask(barber)"
              >
                <app-icon name="trash" />
              </button>
            </div>
          </li>
        } @empty {
          <li class="border-b border-line py-6 text-mute">No barbers yet. Clients can book once you add one.</li>
        }
      </ul>
    }

    @if (deleting(); as barber) {
      <app-modal [heading]="'Delete ' + barber.name + '?'" (closed)="deleting.set(null)">
        <p class="text-mute">They disappear from the website and the booking page. Past visits stay in the calendar.</p>
        @if (error()) {
          <p role="alert" class="notice mt-4">{{ error() }}</p>
        }
        <div class="mt-6 flex flex-wrap gap-3">
          <button type="button" class="btn btn-danger" [disabled]="pending()" (click)="remove(barber)">
            Delete barber
          </button>
          <button type="button" class="btn btn-quiet" (click)="deleting.set(null)">Keep them</button>
        </div>
      </app-modal>
    }
  `,
})
export class Barbers {
  private readonly api = inject(Api);
  private readonly toast = inject(Toast);

  protected readonly barbers = resource({ loader: this.api.adminBarbers });
  protected readonly deleting = signal<AdminBarber | null>(null);
  protected readonly pending = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly workingDays = (b: AdminBarber) => weekdayRanges(b.hours.map((h) => h.weekday));
  protected readonly daysOff = (b: AdminBarber) => {
    const shown = b.daysOff.slice(0, 3).map(formatDayShort).join(', ');
    return b.daysOff.length > 3 ? `${shown} and ${b.daysOff.length - 3} more` : shown;
  };

  protected ask(barber: AdminBarber) {
    this.error.set(null);
    this.deleting.set(barber);
  }

  protected async remove(barber: AdminBarber) {
    this.pending.set(true);
    try {
      await this.api.deleteBarber(barber.id);
      this.deleting.set(null);
      this.toast.show('Barber deleted');
      this.barbers.reload();
    } catch (err) {
      this.error.set(toApiError(err).message);
    } finally {
      this.pending.set(false);
    }
  }
}
