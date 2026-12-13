import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-logo',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink="/" class="display flex min-h-11 items-center gap-2.5 text-2xl" aria-label="Blade & Co., home page">
      <img src="favicon.svg" alt="" width="28" height="28" class="size-7" />
      Blade &amp; Co.
    </a>
  `,
})
export class Logo {}
