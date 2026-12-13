import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { Status } from '../core/models';

export const STATUS_LABEL: Record<Status, string> = {
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
  no_show: 'No-show',
};

const STYLE: Record<Status, string> = {
  confirmed: 'bg-lime text-ink',
  completed: 'bg-raised text-bone',
  cancelled: 'border border-line text-mute',
  no_show: 'border border-danger/60 text-danger',
};

@Component({
  selector: 'app-status-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span [class]="classes()">{{ label() }}</span>`,
  host: { class: 'inline-flex' },
})
export class StatusBadge {
  readonly status = input.required<Status>();
  protected readonly label = computed(() => STATUS_LABEL[this.status()]);
  protected readonly classes = computed(
    () => `rounded-md px-2 py-0.5 text-sm font-semibold whitespace-nowrap ${STYLE[this.status()]}`,
  );
}
