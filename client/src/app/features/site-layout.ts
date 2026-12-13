import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { Auth } from '../core/auth';
import { SHOP } from '../core/shop';
import { Logo } from '../ui/logo';

@Component({
  selector: 'app-site-layout',
  imports: [RouterLink, RouterOutlet, Logo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a
      href="#main"
      (click)="skip($event, main)"
      class="btn btn-primary fixed top-2 left-2 z-50 -translate-y-20 focus:translate-y-0"
    >
      Skip to content
    </a>
    <header class="sticky top-0 z-40 border-b border-line bg-ink pt-[env(safe-area-inset-top)]">
      <div class="shell flex min-h-16 items-center justify-between gap-4">
        <app-logo />
        <nav aria-label="Main" class="flex items-center gap-1 sm:gap-3">
          <a routerLink="/" fragment="services" class="btn btn-sm hidden hover:text-lime md:inline-flex">Services</a>
          <a routerLink="/" fragment="barbers" class="btn btn-sm hidden hover:text-lime md:inline-flex">Barbers</a>
          @if (auth.user(); as user) {
            @if (user.role === 'admin') {
              <a routerLink="/admin" class="btn btn-sm hover:text-lime">Admin</a>
            } @else {
              <a routerLink="/account" class="btn btn-sm hover:text-lime">My visits</a>
            }
          } @else if (auth.ready()) {
            <a routerLink="/login" class="btn btn-sm hover:text-lime">Log in</a>
          }
          <a routerLink="/book" class="btn btn-sm btn-primary gap-1"
            >Book<span class="hidden sm:inline">a visit</span></a
          >
        </nav>
      </div>
    </header>

    <main #main id="main" tabindex="-1" class="min-h-[calc(100dvh-4rem)] outline-none">
      <router-outlet />
    </main>

    <footer class="border-t border-line">
      <div class="shell flex flex-col gap-2 py-8 text-sm text-mute sm:flex-row sm:justify-between">
        <p>{{ shop.name }} Barbershop, {{ shop.address }}</p>
        <p>A fictional shop, built as a portfolio project.</p>
      </div>
    </footer>
  `,
})
export class SiteLayout {
  protected readonly auth = inject(Auth);
  protected readonly shop = SHOP;

  // <base href="/"> would turn a plain #main link into a navigation to the home page.
  protected skip(event: Event, main: HTMLElement) {
    event.preventDefault();
    main.focus();
  }
}
