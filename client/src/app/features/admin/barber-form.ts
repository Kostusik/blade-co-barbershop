import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  resource,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { type AbstractControl, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api } from '../../core/api';
import { toApiError } from '../../core/api-error';
import { addDays, formatDayShort, isDay, today, WEEKDAYS } from '../../core/dates';
import { Toast } from '../../core/toast';
import { Avatar } from '../../ui/avatar';
import { applyServerErrors, readyToSubmit } from '../../ui/form-errors';
import { Icon } from '../../ui/icon';
import { LoadError } from '../../ui/load-error';
import { TextField } from '../../ui/text-field';
import { resizePhoto } from './resize-photo';

const TIMES = Array.from({ length: 33 }, (_, i) => {
  const total = 7 * 60 + i * 30;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${total % 60 ? '30' : '00'}`;
});

const endAfterStart = (group: AbstractControl<{ works: boolean; start: string; end: string }>) =>
  group.value.works && group.value.start >= group.value.end ? { range: true } : null;

const dayGroup = (works: boolean) =>
  new FormGroup(
    {
      works: new FormControl(works, { nonNullable: true }),
      start: new FormControl('10:00', { nonNullable: true }),
      end: new FormControl('19:00', { nonNullable: true }),
    },
    { validators: endAfterStart },
  );

@Component({
  selector: 'app-barber-form',
  imports: [ReactiveFormsModule, RouterLink, Avatar, Icon, LoadError, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './barber-form.html',
})
export class BarberForm {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly toast = inject(Toast);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Route parameter: a barber id, or "new" */
  readonly id = input.required<string>();
  protected readonly isNew = computed(() => this.id() === 'new');

  protected readonly data = resource({
    params: () => this.id(),
    loader: async ({ params }) => {
      const [services, barbers] = await Promise.all([this.api.services(), this.api.adminBarbers()]);
      return { services, barber: barbers.find((b) => b.id === Number(params)) };
    },
  });
  protected readonly missing = computed(() => this.data.hasValue() && !this.isNew() && !this.data.value().barber);

  protected readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(2), Validators.maxLength(80)],
    }),
    title: new FormControl('Barber', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(2), Validators.maxLength(80)],
    }),
    bio: new FormControl('', { nonNullable: true, validators: Validators.maxLength(300) }),
  });
  protected readonly week = WEEKDAYS.map((name, i) => ({ name, weekday: i + 1, group: dayGroup(i < 5) }));
  private readonly weekGroup = new FormGroup(Object.fromEntries(this.week.map((d) => [d.name, d.group])));
  private readonly weekValue = toSignal(this.weekGroup.valueChanges);

  protected readonly serviceIds = signal<ReadonlySet<number>>(new Set());
  protected readonly daysOff = signal<string[]>([]);
  protected readonly photo = signal<Blob | null>(null);
  protected readonly photoPreview = signal<string | null>(null);

  protected readonly submitted = signal(false);
  protected readonly pending = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly photoError = signal<string | null>(null);
  protected readonly servicesError = computed(() => this.submitted() && !this.serviceIds().size);
  protected readonly weekError = computed(() => {
    this.weekValue();
    return this.submitted() && !this.week.some((d) => d.group.value.works);
  });

  protected readonly times = TIMES;
  protected readonly today = today;
  protected readonly formatDay = formatDayShort;

  constructor() {
    effect(() => {
      const barber = this.data.hasValue() ? this.data.value().barber : undefined;
      if (!barber) return;
      this.form.reset(barber);
      for (const day of this.week) {
        const hours = barber.hours.find((h) => h.weekday === day.weekday);
        day.group.setValue({ works: !!hours, start: hours?.start ?? '10:00', end: hours?.end ?? '19:00' });
      }
      this.serviceIds.set(new Set(barber.serviceIds));
      this.daysOff.set(barber.daysOff);
      this.photoPreview.set(barber.photoUrl);
    });
    inject(DestroyRef).onDestroy(() => this.releasePreview());
  }

  protected toggleService(id: number) {
    this.serviceIds.update((ids) => {
      const next = new Set(ids);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  /** Adds one day, or every day of a range such as a vacation. */
  protected addDaysOff(from: HTMLInputElement, to: HTMLInputElement) {
    if (!isDay(from.value)) return;
    const last = isDay(to.value) && to.value > from.value ? to.value : from.value;
    const added: string[] = [];
    for (let day = from.value; day <= last && added.length < 90; day = addDays(day, 1)) added.push(day);
    this.daysOff.update((days) => [...new Set([...days, ...added])].sort());
    from.value = to.value = '';
  }

  protected removeDayOff(day: string) {
    this.daysOff.update((days) => days.filter((d) => d !== day));
  }

  protected async pickPhoto(event: Event) {
    const field = event.target as HTMLInputElement;
    const file = field.files?.[0];
    field.value = '';
    if (!file) return;
    this.photoError.set(null);
    try {
      const photo = await resizePhoto(file);
      this.releasePreview();
      this.photo.set(photo);
      this.photoPreview.set(URL.createObjectURL(photo));
    } catch {
      this.photoError.set('This file could not be opened as an image. Try a JPG or PNG.');
    }
  }

  protected async save() {
    this.submitted.set(true);
    this.error.set(null);
    const formReady = readyToSubmit(this.form, this.host.nativeElement);
    if (!formReady || this.servicesError() || this.weekError() || this.weekGroup.invalid) {
      this.error.set('Some fields need your attention.');
      return;
    }

    this.pending.set(true);
    try {
      const { id, conflicts } = await this.api.saveBarber(this.isNew() ? null : Number(this.id()), {
        ...this.form.getRawValue(),
        serviceIds: [...this.serviceIds()],
        hours: this.week
          .filter((d) => d.group.value.works)
          .map(({ weekday, group }) => ({ weekday, start: group.getRawValue().start, end: group.getRawValue().end })),
        daysOff: this.daysOff(),
      });

      let message = 'Barber saved';
      if (conflicts) {
        message = `Saved. ${conflicts} upcoming ${conflicts === 1 ? 'visit is' : 'visits are'} outside the new schedule.`;
      }
      const photo = this.photo();
      if (photo) {
        // The barber is already saved here, so a failed upload must not look like a failed save.
        await this.api.uploadPhoto(id, photo).catch(() => {
          message = 'Barber saved, but the photo did not upload. Try adding it again.';
        });
      }
      this.toast.show(message);
      await this.router.navigateByUrl('/admin/barbers');
    } catch (err) {
      const error = toApiError(err);
      applyServerErrors(this.form, error);
      this.error.set(error.message);
    } finally {
      this.pending.set(false);
    }
  }

  private releasePreview() {
    const url = this.photoPreview();
    if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
  }
}
