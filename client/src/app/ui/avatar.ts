import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** A barber photo that falls back to initials. Size and shape come from the host class. */
@Component({
  selector: 'app-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (src()) {
      <img [src]="src()" [alt]="alt()" loading="lazy" class="size-full object-cover object-top" />
    } @else {
      <span aria-hidden="true" class="display text-mute">{{ initials() }}</span>
    }
  `,
  host: { class: 'grid shrink-0 place-items-center overflow-hidden bg-raised' },
})
export class Avatar {
  readonly name = input.required<string>();
  readonly src = input.required<string | null>();
  /** Leave empty when the name is printed next to the photo. */
  readonly alt = input('');
  protected readonly initials = computed(() =>
    this.name()
      .split(' ')
      .map((w) => w[0])
      .join('')
      .slice(0, 2),
  );
}
