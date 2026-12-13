import { ChangeDetectionStrategy, Component, ElementRef, inject, input, signal } from '@angular/core';
import { type AbstractControl, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { toApiError } from '../../core/api-error';
import { Auth, homeFor } from '../../core/auth';
import { applyServerErrors, readyToSubmit } from '../../ui/form-errors';
import { TextField } from '../../ui/text-field';
import { safeReturnUrl } from './login';

// Both rules repeat the server's. `required` reports empty values, so these stay silent on them.
const phone = ({ value }: AbstractControl<string>) =>
  !value || /^\+?\d{10,15}$/.test(value.replace(/[\s()-]/g, ''))
    ? null
    : { message: 'Enter a phone number with 10 to 15 digits.' };

const strongPassword = ({ value }: AbstractControl<string>) =>
  !value || (/\p{L}/u.test(value) && /\d/.test(value))
    ? null
    : { message: 'Include at least one letter and one number.' };

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="shell py-10 sm:py-16">
      <div class="max-w-md">
        <h1 class="text-5xl sm:text-6xl">Create an account</h1>
        <p class="mt-3 text-mute">We use your contacts only to confirm visits and to call if something changes.</p>
        <form class="mt-8 grid gap-5" [formGroup]="form" (ngSubmit)="submit()" novalidate>
          @if (error()) {
            <p role="alert" class="notice">{{ error() }}</p>
          }
          <app-text-field label="Name" autocomplete="name" [control]="form.controls.name" />
          <app-text-field label="Email" type="email" autocomplete="email" [control]="form.controls.email" />
          <app-text-field
            label="Phone"
            type="tel"
            autocomplete="tel"
            hint="For example, +380 50 123 45 67"
            [control]="form.controls.phone"
          />
          <app-text-field
            label="Password"
            type="password"
            autocomplete="new-password"
            hint="At least 8 characters, with a letter and a number"
            [control]="form.controls.password"
          />
          <button class="btn btn-primary" [disabled]="pending()">
            {{ pending() ? 'Creating account…' : 'Create account' }}
          </button>
        </form>
        <p class="mt-5">
          Already registered?
          <a routerLink="/login" [queryParams]="{ returnUrl: returnUrl() }" class="link">Log in</a>
        </p>
      </div>
    </section>
  `,
})
export class Register {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly returnUrl = input<string>();
  protected readonly pending = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(2), Validators.maxLength(80)],
    }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
    phone: new FormControl('', { nonNullable: true, validators: [Validators.required, phone] }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(8), Validators.maxLength(72), strongPassword],
    }),
  });

  protected async submit() {
    this.error.set(null);
    if (!readyToSubmit(this.form, this.host.nativeElement)) return;
    this.pending.set(true);
    try {
      const user = await this.auth.register(this.form.getRawValue());
      await this.router.navigateByUrl(safeReturnUrl(this.returnUrl()) ?? homeFor(user));
    } catch (err) {
      const error = toApiError(err);
      if (!applyServerErrors(this.form, error)) this.error.set(error.message);
    } finally {
      this.pending.set(false);
    }
  }
}
