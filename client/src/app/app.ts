import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Toast } from './core/toast';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <router-outlet />
    <div
      role="status"
      class="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-4 pb-[calc(env(safe-area-inset-bottom)+5.5rem)] md:pb-6"
    >
      @if (toast.message(); as message) {
        <p class="animate-rise rounded-lg bg-bone px-4 py-3 font-semibold text-ink">{{ message }}</p>
      }
    </div>
  `,
})
export class App {
  protected readonly toast = inject(Toast);
}
