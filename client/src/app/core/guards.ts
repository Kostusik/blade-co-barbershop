import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { Auth, homeFor } from './auth';
import type { Role } from './models';

export const requireRole =
  (role: Role): CanActivateFn =>
  async (_route, state) => {
    const auth = inject(Auth);
    const router = inject(Router);
    await auth.restored;

    const user = auth.user();
    if (!user) return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
    return user.role === role || router.parseUrl(homeFor(user));
  };

/** Keeps logged-in users away from the login and register pages. */
export const guestOnly: CanActivateFn = async () => {
  const auth = inject(Auth);
  const router = inject(Router);
  await auth.restored;

  const user = auth.user();
  return !user || router.parseUrl(homeFor(user));
};
