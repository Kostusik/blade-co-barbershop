import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';
import { Icon } from './icon';

/** Native <dialog>: focus trap, Escape and inert background come from the browser. Render it with @if. */
@Component({
  selector: 'app-modal',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      #dialog
      aria-labelledby="modal-title"
      class="max-h-[90dvh] w-[calc(100%-2rem)] max-w-md animate-rise overflow-y-auto rounded-2xl border border-line bg-panel p-5 text-bone sm:p-6"
      (close)="closed.emit()"
      (click)="closeOnBackdrop($event)"
    >
      <div class="mb-4 flex items-start justify-between gap-4">
        <h2 id="modal-title" class="pt-2 text-3xl">{{ heading() }}</h2>
        <button type="button" class="btn btn-sm btn-quiet px-3" aria-label="Close" (click)="dialog.close()">
          <app-icon name="x" />
        </button>
      </div>
      <ng-content />
    </dialog>
  `,
})
export class Modal {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly heading = input.required<string>();
  readonly closed = output();

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }

  // A block body on purpose: a template expression that evaluates to false makes Angular call
  // preventDefault(), which would stop every form inside the dialog from submitting.
  protected closeOnBackdrop(event: MouseEvent) {
    if (event.target === this.dialog().nativeElement) this.dialog().nativeElement.close();
  }
}
