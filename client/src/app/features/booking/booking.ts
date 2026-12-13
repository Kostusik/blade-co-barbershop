import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  type ElementRef,
  inject,
  input,
  linkedSignal,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Api } from '../../core/api';
import { toApiError } from '../../core/api-error';
import { Auth } from '../../core/auth';
import { dayNumber, formatDayLong, formatMonth, formatWeekday, today, weekdayRanges } from '../../core/dates';
import type { Barber, ClientAppointment } from '../../core/models';
import { SHOP } from '../../core/shop';
import { Avatar } from '../../ui/avatar';
import { Icon } from '../../ui/icon';
import { LoadError } from '../../ui/load-error';
import { PricePipe } from '../../ui/price-pipe';

type Step = 'service' | 'barber' | 'time' | 'confirm';

const STEPS: { id: Step; label: string; title: string }[] = [
  { id: 'service', label: 'Service', title: 'What are we doing?' },
  { id: 'barber', label: 'Barber', title: 'Who should do it?' },
  { id: 'time', label: 'Time', title: 'When suits you?' },
  { id: 'confirm', label: 'Confirm', title: 'All good?' },
];

/**
 * The whole selection lives in the URL (?service=1&barber=any&date=…&time=…). That gives the browser
 * Back button, shareable links and "log in, then continue" without any extra state.
 */
@Component({
  selector: 'app-booking',
  imports: [RouterLink, Avatar, Icon, LoadError, PricePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './booking.html',
})
export class Booking {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  private readonly dayStrip = viewChild<ElementRef<HTMLElement>>('dayStrip');
  protected readonly auth = inject(Auth);
  protected readonly shop = SHOP;
  protected readonly steps = STEPS;

  // Query parameters, bound by the router
  readonly service = input<string>();
  readonly barber = input<string>();
  readonly date = input<string>();
  readonly time = input<string>();

  protected readonly catalog = resource({
    loader: async () => {
      const [services, barbers] = await Promise.all([this.api.services(), this.api.barbers()]);
      return { services, barbers };
    },
  });

  private readonly data = computed(() => (this.catalog.hasValue() ? this.catalog.value() : undefined));

  protected readonly selectedService = computed(() =>
    this.data()?.services.find((s) => s.id === Number(this.service())),
  );

  /** Barber from the URL, ignored when they do not offer the chosen service. */
  protected readonly selectedBarber = computed(() => {
    const barber = this.data()?.barbers.find((b) => b.id === Number(this.barber()));
    const service = this.selectedService();
    return barber && (!service || barber.serviceIds.includes(service.id)) ? barber : undefined;
  });
  private readonly barberChosen = computed(() => this.barber() === 'any' || !!this.selectedBarber());

  /** A link from a barber card (?barber=2) narrows the services to what that barber does. */
  protected readonly serviceOptions = computed(() => {
    const barber = this.selectedBarber();
    return this.data()?.services.filter((s) => !barber || barber.serviceIds.includes(s.id)) ?? [];
  });
  protected readonly barberOptions = computed(
    () => this.data()?.barbers.filter((b) => b.serviceIds.includes(this.selectedService()?.id ?? 0)) ?? [],
  );

  protected readonly availability = resource({
    params: () => {
      const serviceId = this.selectedService()?.id;
      return serviceId && this.barberChosen() ? { serviceId, barberId: this.selectedBarber()?.id ?? null } : undefined;
    },
    loader: ({ params }) => this.api.availability(params.serviceId, params.barberId, today(), SHOP.horizonDays),
  });
  protected readonly days = computed(() => (this.availability.hasValue() ? this.availability.value() : []));
  protected readonly noFreeDays = computed(
    () => this.availability.hasValue() && !this.days().some((d) => d.slots.length),
  );

  /** The day open in the picker: from the URL if it has free slots, otherwise the nearest one that does. */
  protected readonly activeDate = linkedSignal(() => {
    const open = this.days().filter((d) => d.slots.length);
    return (open.find((d) => d.date === this.date()) ?? open[0])?.date;
  });

  protected readonly slotGroups = computed(() => {
    const slots = this.days().find((d) => d.date === this.activeDate())?.slots ?? [];
    return [
      { label: 'Morning', slots: slots.filter((s) => s.time < '12:00') },
      { label: 'Afternoon', slots: slots.filter((s) => s.time >= '12:00' && s.time < '17:00') },
      { label: 'Evening', slots: slots.filter((s) => s.time >= '17:00') },
    ].filter((g) => g.slots.length);
  });

  protected readonly selectedSlot = computed(() =>
    this.days()
      .find((d) => d.date === this.date())
      ?.slots.find((s) => s.time === this.time()),
  );
  /** The URL names a time that is no longer free. */
  protected readonly slotGone = computed(
    () => !!this.date() && !!this.time() && this.availability.hasValue() && !this.selectedSlot(),
  );

  protected readonly step = computed<Step>(() => {
    if (!this.selectedService()) return 'service';
    if (!this.barberChosen()) return 'barber';
    if (!this.date() || !this.time() || this.slotGone()) return 'time';
    return 'confirm';
  });
  protected readonly stepIndex = computed(() => STEPS.findIndex((s) => s.id === this.step()));
  protected readonly currentStep = computed(() => STEPS[this.stepIndex()]);

  protected readonly pending = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly booked = signal<ClientAppointment | null>(null);
  /** Brings the visitor back to this exact selection after logging in. */
  protected readonly loginParams = computed(() => {
    const queryParams = { service: this.service(), barber: this.barber(), date: this.date(), time: this.time() };
    return { returnUrl: this.router.createUrlTree(['/book'], { queryParams }).toString() };
  });

  protected readonly formatDayLong = formatDayLong;
  protected readonly formatWeekday = formatWeekday;
  protected readonly formatMonth = formatMonth;
  protected readonly dayNumber = dayNumber;
  protected readonly workingDays = (barber: Barber) => weekdayRanges(barber.hours.map((h) => h.weekday));

  constructor() {
    // Keeps the selected day in view when it sits further along the strip.
    afterRenderEffect(() => {
      const strip = this.dayStrip()?.nativeElement;
      const day = this.activeDate() && strip?.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (!strip || !day) return;
      const { left, right } = day.getBoundingClientRect();
      if (left < 0 || right > strip.clientWidth) strip.scrollLeft += left - strip.clientWidth / 2;
    });

    // Moves screen-reader and keyboard users to the new step, but not on first load.
    let previous: string | undefined;
    effect(() => {
      const current = this.booked() ? 'done' : this.step();
      if (!this.catalog.hasValue()) return;
      if (previous && previous !== current) setTimeout(() => this.heading()?.nativeElement.focus());
      previous = current;
    });
  }

  protected choose(params: { service?: number; barber?: number | 'any'; date?: string; time?: string }) {
    this.error.set(null);
    void this.router.navigate(['/book'], { queryParams: params, queryParamsHandling: 'merge' });
  }

  /** Returns to a step by dropping it and everything after it from the URL. */
  protected goTo(step: Step) {
    const cleared = { date: null, time: null };
    const queryParams =
      step === 'service'
        ? { ...cleared, service: null }
        : step === 'barber'
          ? { ...cleared, barber: null }
          : { time: null };
    this.error.set(null);
    void this.router.navigate(['/book'], { queryParams, queryParamsHandling: 'merge' });
  }

  protected async confirm() {
    const service = this.selectedService();
    const slot = this.selectedSlot();
    if (!service || !slot || this.pending()) return;

    this.error.set(null);
    this.pending.set(true);
    try {
      this.booked.set(
        await this.api.book({
          serviceId: service.id,
          barberId: this.selectedBarber()?.id ?? null,
          startsAt: slot.startsAt,
        }),
      );
    } catch (err) {
      const { code, message } = toApiError(err);
      this.error.set(message);
      // Fresh slots no longer contain the taken time, which returns the visitor to the time step.
      if (code === 'SLOT_TAKEN' || code === 'IN_PAST') this.availability.reload();
    } finally {
      this.pending.set(false);
    }
  }
}
