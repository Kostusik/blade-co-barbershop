import { ChangeDetectionStrategy, Component, computed, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../../core/api';
import { relativeDay, WEEKDAYS, weekdayRanges } from '../../core/dates';
import type { Barber } from '../../core/models';
import { SHOP } from '../../core/shop';
import { Avatar } from '../../ui/avatar';
import { Icon } from '../../ui/icon';
import { LoadError } from '../../ui/load-error';
import { PricePipe } from '../../ui/price-pipe';

@Component({
  selector: 'app-home',
  imports: [RouterLink, Avatar, Icon, LoadError, PricePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.html',
})
export class Home {
  private readonly api = inject(Api);
  protected readonly shop = SHOP;
  protected readonly relativeDay = relativeDay;

  protected readonly services = resource({ loader: this.api.services });
  protected readonly barbers = resource({ loader: this.api.barbers });
  protected readonly next = resource({ loader: this.api.nextSlot });

  /** Opening hours are the widest span of barber shifts, so they always match the real schedule. */
  protected readonly openingHours = computed(() => {
    const shifts = this.barbers.hasValue() ? this.barbers.value().flatMap((b) => b.hours) : [];
    return WEEKDAYS.map((name, i) => {
      const day = shifts.filter((h) => h.weekday === i + 1);
      const open = day.map((h) => h.start).sort()[0];
      const close = day
        .map((h) => h.end)
        .sort()
        .at(-1);
      return { name, hours: open ? `${open}–${close}` : 'Closed' };
    });
  });

  protected workingDays = (barber: Barber) => weekdayRanges(barber.hours.map((h) => h.weekday));
}
