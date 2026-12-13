import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  type OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { type FormControl, ReactiveFormsModule, type ValidationErrors } from '@angular/forms';

let nextId = 0;

function describe(errors: ValidationErrors | null, label: string): string | null {
  if (!errors) return null;
  // `server` holds a message from the API, `message` one from a custom validator.
  if (errors['server'] ?? errors['message']) return errors['server'] ?? errors['message'];
  if (errors['required']) return `${label.split(',')[0]} is required.`;
  if (errors['email']) return 'Enter a valid email, like name@example.com.';
  if (errors['minlength']) return `Use at least ${errors['minlength'].requiredLength} characters.`;
  if (errors['maxlength']) return `Use ${errors['maxlength'].requiredLength} characters or fewer.`;
  if (errors['min']) return `Enter ${errors['min'].min} or more.`;
  if (errors['max']) return `Enter ${errors['max'].max} or less.`;
  return 'Check this field.';
}

/** Label, control, hint and error wired together for screen readers. Errors appear after blur or submit. */
@Component({
  selector: 'app-text-field',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label [for]="id" class="mb-1.5 block font-medium">{{ label() }}</label>
    @if (multiline()) {
      <textarea
        [id]="id"
        rows="3"
        class="input"
        [formControl]="control()"
        [attr.aria-invalid]="error() ? true : null"
        [attr.aria-describedby]="describedBy()"
      ></textarea>
    } @else if (type() === 'number') {
      <!-- A static type is required: Angular picks the numeric value accessor at compile time. -->
      <input
        [id]="id"
        class="input"
        type="number"
        step="any"
        [formControl]="control()"
        [attr.inputmode]="inputmode() || null"
        [attr.aria-invalid]="error() ? true : null"
        [attr.aria-describedby]="describedBy()"
      />
    } @else {
      <input
        [id]="id"
        class="input"
        [type]="type()"
        [formControl]="control()"
        [attr.autocomplete]="autocomplete() || null"
        [attr.inputmode]="inputmode() || null"
        [attr.aria-invalid]="error() ? true : null"
        [attr.aria-describedby]="describedBy()"
      />
    }
    @if (error(); as message) {
      <p [id]="id + '-error'" class="mt-1.5 text-sm text-danger">{{ message }}</p>
    } @else if (hint()) {
      <p [id]="id + '-hint'" class="mt-1.5 text-sm text-mute">{{ hint() }}</p>
    }
  `,
  host: { class: 'block' },
})
export class TextField implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly tick = signal(0);
  protected readonly id = `field-${nextId++}`;

  readonly label = input.required<string>();
  // Accepts string and number controls alike.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly control = input.required<FormControl<any>>();
  readonly type = input<'text' | 'email' | 'password' | 'tel' | 'number'>('text');
  readonly autocomplete = input('');
  readonly inputmode = input('');
  readonly hint = input('');
  readonly multiline = input(false);

  protected readonly error = computed(() => {
    this.tick();
    const control = this.control();
    return control.touched ? describe(control.errors, this.label()) : null;
  });
  protected readonly describedBy = computed(() =>
    this.error() ? `${this.id}-error` : this.hint() ? `${this.id}-hint` : null,
  );

  ngOnInit() {
    // Control state is not signal-based, so every control event bumps a signal.
    this.control()
      .events.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.tick.update((n) => n + 1));
  }
}
