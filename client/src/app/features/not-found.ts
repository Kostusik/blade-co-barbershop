import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="shell py-20">
      <h1 class="text-5xl sm:text-7xl">This page got trimmed</h1>
      <p class="mt-4 mb-8 max-w-prose text-mute">The address is wrong or the page has moved.</p>
      <a routerLink="/" class="btn btn-primary">Go to the home page</a>
    </section>
  `,
})
export class NotFound {}
