import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { toApiError } from '../core/api-error';

@Component({
  selector: 'app-load-error',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div role="alert" class="notice flex flex-wrap items-center justify-between gap-3">
      <p>{{ message() }}</p>
      <button type="button" class="btn btn-sm btn-quiet" (click)="retry.emit()">Try again</button>
    </div>
  `,
})
export class LoadError {
  readonly error = input.required<unknown>();
  readonly retry = output();
  protected readonly message = computed(() => toApiError(this.error()).message);
}
