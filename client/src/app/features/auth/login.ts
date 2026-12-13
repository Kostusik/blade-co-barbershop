import { ChangeDetectionStrategy, Component, ElementRef, inject, input, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { toApiError } from '../../core/api-error';
import { Auth, homeFor } from '../../core/auth';
import { DEMO_ACCOUNTS } from '../../core/shop';
import { applyServerErrors, readyToSubmit } from '../../ui/form-errors';
import { TextField } from '../../ui/text-field';

/** Only in-app paths are followed, so a crafted link cannot send people elsewhere after login. */
export const safeReturnUrl = (url: string | undefined) => (url?.startsWith('/') && !url.startsWith('//') ? url : null);

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="shell grid max-w-4xl gap-10 py-10 sm:py-16 md:grid-cols-2">
      <div>
        <h1 class="text-5xl sm:text-6xl">Log in</h1>
        @if (returnUrl()?.startsWith('/book')) {
          <p class="mt-3 text-mute">Your selection is saved. Log in to confirm the booking.</p>
        }
        <form class="mt-8 grid gap-5" [formGroup]="form" (ngSubmit)="submit()" novalidate>
          @if (error()) {
            <p role="alert" class="notice">{{ error() }}</p>
          }
          <app-text-field label="Email" type="email" autocomplete="email" [control]="form.controls.email" />
          <app-text-field
            label="Password"
            type="password"
            autocomplete="current-password"
            [control]="form.controls.password"
          />
          <button class="btn btn-primary" [disabled]="pending()">{{ pending() ? 'Logging in…' : 'Log in' }}</button>
        </form>
        <p class="mt-5">
          New here?
          <a routerLink="/register" [queryParams]="{ returnUrl: returnUrl() }" class="link">Create an account</a>
        </p>
      </div>

      <aside class="self-start rounded-2xl border border-line bg-panel p-5" aria-labelledby="demo-title">
        <h2 id="demo-title" class="text-2xl">Just looking around?</h2>
        <p class="mt-2 text-mute">This is a portfolio demo. Use either account, no sign-up needed.</p>
        <ul class="mt-4 grid gap-3">
          @for (account of demo; track account.email) {
            <li class="rounded-xl bg-ink p-4">
              <p class="font-semibold">{{ account.role }}</p>
              <dl class="mt-1 text-sm text-mute">
                <div>
                  <dt class="sr-only">Email</dt>
                  <dd>{{ account.email }}</dd>
                </div>
                <div>
                  <dt class="sr-only">Password</dt>
                  <dd>{{ account.password }}</dd>
                </div>
              </dl>
              <button
                type="button"
                class="btn btn-sm btn-quiet mt-3 w-full"
                [disabled]="pending()"
                (click)="useDemo(account)"
              >
                Log in as {{ account.role.toLowerCase() }}
              </button>
            </li>
          }
        </ul>
      </aside>
    </section>
  `,
})
export class Login {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly returnUrl = input<string>();
  protected readonly demo = DEMO_ACCOUNTS;
  protected readonly pending = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = new FormGroup({
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
    password: new FormControl('', { nonNullable: true, validators: Validators.required }),
  });

  protected useDemo({ email, password }: { email: string; password: string }) {
    this.form.setValue({ email, password });
    return this.submit();
  }

  protected async submit() {
    this.error.set(null);
    if (!readyToSubmit(this.form, this.host.nativeElement)) return;
    this.pending.set(true);
    try {
      const { email, password } = this.form.getRawValue();
      const user = await this.auth.login(email, password);
      await this.router.navigateByUrl(safeReturnUrl(this.returnUrl()) ?? homeFor(user));
    } catch (err) {
      const error = toApiError(err);
      if (!applyServerErrors(this.form, error)) this.error.set(error.message);
    } finally {
      this.pending.set(false);
    }
  }
}
