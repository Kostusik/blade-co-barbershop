import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { toApiError } from '../../core/api-error';
import { Auth } from '../../core/auth';
import { Toast } from '../../core/toast';
import { Icon, type IconName } from '../../ui/icon';
import { Logo } from '../../ui/logo';

const LINKS: { path: string; label: string; icon: IconName }[] = [
  { path: '/admin', label: 'Today', icon: 'home' },
  { path: '/admin/calendar', label: 'Calendar', icon: 'calendar' },
  { path: '/admin/services', label: 'Services', icon: 'scissors' },
  { path: '/admin/barbers', label: 'Barbers', icon: 'users' },
];

@Component({
  selector: 'app-admin-layout',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, Icon, Logo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="md:grid md:min-h-dvh md:grid-cols-[14rem_1fr]">
      <header
        class="flex items-center justify-between border-b border-line px-5 py-2 md:sticky md:top-0 md:h-dvh md:flex-col md:items-stretch md:justify-start md:border-r md:border-b-0 md:p-4"
      >
        <app-logo class="md:mb-6 md:px-2" />
        <nav
          aria-label="Admin"
          class="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-line bg-ink pb-[env(safe-area-inset-bottom)] md:static md:grid-cols-1 md:gap-1 md:border-0"
        >
          @for (link of links; track link.path) {
            <a
              [routerLink]="link.path"
              routerLinkActive="active"
              [routerLinkActiveOptions]="{ exact: link.path === '/admin' }"
              ariaCurrentWhenActive="page"
              class="flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold text-mute transition-colors hover:text-bone [&.active]:text-lime md:min-h-11 md:[&.active]:bg-panel md:flex-row md:justify-start md:gap-3 md:rounded-lg md:px-3 md:text-base"
            >
              <app-icon [name]="link.icon" /> {{ link.label }}
            </a>
          }
        </nav>
        <button
          type="button"
          class="btn btn-sm text-mute hover:text-bone md:mt-auto md:justify-start md:px-3"
          (click)="logout()"
        >
          <app-icon name="logout" /> Log out
        </button>
      </header>
      <main class="min-w-0 px-5 pt-6 pb-28 sm:px-8 md:py-10">
        <router-outlet />
      </main>
    </div>
  `,
})
export class AdminLayout {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly toast = inject(Toast);
  protected readonly links = LINKS;

  protected async logout() {
    try {
      await this.auth.logout();
      await this.router.navigateByUrl('/');
    } catch (err) {
      this.toast.show(toApiError(err).message);
    }
  }
}
