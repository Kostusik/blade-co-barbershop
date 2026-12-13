import { ChangeDetectionStrategy, Component, ElementRef, inject, resource, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Api } from '../../core/api';
import { toApiError } from '../../core/api-error';
import type { Service } from '../../core/models';
import { Toast } from '../../core/toast';
import { applyServerErrors, readyToSubmit } from '../../ui/form-errors';
import { Icon } from '../../ui/icon';
import { LoadError } from '../../ui/load-error';
import { Modal } from '../../ui/modal';
import { PricePipe } from '../../ui/price-pipe';
import { TextField } from '../../ui/text-field';

const text = (...validators: (typeof Validators.required)[]) => new FormControl('', { nonNullable: true, validators });

@Component({
  selector: 'app-services',
  imports: [ReactiveFormsModule, Icon, LoadError, Modal, PricePipe, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex items-center justify-between gap-4">
      <h1 class="text-5xl">Services</h1>
      <button type="button" class="btn btn-primary" (click)="edit(null)"><app-icon name="plus" /> Add service</button>
    </div>

    @if (services.error(); as error) {
      <app-load-error class="mt-8 block" [error]="error" (retry)="services.reload()" />
    } @else if (!services.hasValue()) {
      <div class="skeleton mt-8 h-72" aria-busy="true"></div>
    } @else {
      <ul class="mt-8 border-t border-line">
        @for (service of services.value(); track service.id) {
          <li class="flex items-center justify-between gap-4 border-b border-line py-4">
            <div class="min-w-0">
              <p class="display text-2xl">{{ service.name }}</p>
              <p class="mt-1">{{ service.price | price }}, {{ service.durationMin }} min</p>
              <p class="text-mute">{{ service.description }}</p>
            </div>
            <div class="flex shrink-0 gap-2">
              <button
                type="button"
                class="btn btn-sm btn-quiet px-3"
                [attr.aria-label]="'Edit ' + service.name"
                (click)="edit(service)"
              >
                <app-icon name="pencil" />
              </button>
              <button
                type="button"
                class="btn btn-sm btn-quiet px-3"
                [attr.aria-label]="'Delete ' + service.name"
                (click)="askDelete(service)"
              >
                <app-icon name="trash" />
              </button>
            </div>
          </li>
        } @empty {
          <li class="border-b border-line py-6 text-mute">No services yet. Clients can book once you add one.</li>
        }
      </ul>
    }

    @if (editing(); as target) {
      <app-modal [heading]="target.service ? 'Edit service' : 'New service'" (closed)="editing.set(null)">
        <form class="grid gap-4" [formGroup]="form" (ngSubmit)="save(target.service)" novalidate>
          <app-text-field label="Name" [control]="form.controls.name" />
          <app-text-field label="Description" [multiline]="true" [control]="form.controls.description" />
          <div class="grid grid-cols-2 gap-4">
            <app-text-field label="Price, ₴" type="number" inputmode="decimal" [control]="form.controls.price" />
            <app-text-field
              label="Duration, min"
              type="number"
              inputmode="numeric"
              [control]="form.controls.durationMin"
            />
          </div>
          @if (target.service) {
            <p class="text-sm text-mute">Existing visits keep their price and time.</p>
          }
          @if (error()) {
            <p role="alert" class="notice">{{ error() }}</p>
          }
          <button class="btn btn-primary" [disabled]="pending()">{{ pending() ? 'Saving…' : 'Save service' }}</button>
        </form>
      </app-modal>
    }

    @if (deleting(); as service) {
      <app-modal [heading]="'Delete ' + service.name + '?'" (closed)="deleting.set(null)">
        <p class="text-mute">Clients will no longer be able to book it. Visits already booked stay in the calendar.</p>
        @if (error()) {
          <p role="alert" class="notice mt-4">{{ error() }}</p>
        }
        <div class="mt-6 flex flex-wrap gap-3">
          <button type="button" class="btn btn-danger" [disabled]="pending()" (click)="remove(service)">
            Delete service
          </button>
          <button type="button" class="btn btn-quiet" (click)="deleting.set(null)">Keep it</button>
        </div>
      </app-modal>
    }
  `,
})
export class Services {
  private readonly api = inject(Api);
  private readonly toast = inject(Toast);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly services = resource({ loader: this.api.services });
  protected readonly editing = signal<{ service: Service | null } | null>(null);
  protected readonly deleting = signal<Service | null>(null);
  protected readonly pending = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = new FormGroup({
    name: text(Validators.required, Validators.minLength(2), Validators.maxLength(80)),
    description: text(Validators.maxLength(300)),
    price: new FormControl<number | null>(null, [Validators.required, Validators.min(0), Validators.max(100_000)]),
    durationMin: new FormControl<number | null>(null, [Validators.required, Validators.min(5), Validators.max(480)]),
  });

  protected edit(service: Service | null) {
    this.error.set(null);
    this.form.reset(service ?? {});
    this.editing.set({ service });
  }

  protected askDelete(service: Service) {
    this.error.set(null);
    this.deleting.set(service);
  }

  protected async save(service: Service | null) {
    this.error.set(null);
    if (!readyToSubmit(this.form, this.host.nativeElement)) return;
    const { name, description, price, durationMin } = this.form.getRawValue();
    await this.run(async () => {
      await this.api.saveService(service?.id ?? null, { name, description, price: price!, durationMin: durationMin! });
      this.editing.set(null);
      this.toast.show('Service saved');
    });
  }

  protected remove(service: Service) {
    return this.run(async () => {
      await this.api.deleteService(service.id);
      this.deleting.set(null);
      this.toast.show('Service deleted');
    });
  }

  private async run(action: () => Promise<void>) {
    this.pending.set(true);
    try {
      await action();
      this.services.reload();
    } catch (err) {
      const error = toApiError(err);
      if (!applyServerErrors(this.form, error)) this.error.set(error.message);
    } finally {
      this.pending.set(false);
    }
  }
}
