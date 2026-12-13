import type { Routes } from '@angular/router';
import { guestOnly, requireRole } from './core/guards';

const brand = 'Blade & Co. Barbershop';

export const routes: Routes = [
  {
    path: 'admin',
    canActivate: [requireRole('admin')],
    loadComponent: () => import('./features/admin/admin-layout').then((m) => m.AdminLayout),
    loadChildren: () => import('./features/admin/admin.routes').then((m) => m.adminRoutes),
  },
  {
    path: '',
    loadComponent: () => import('./features/site-layout').then((m) => m.SiteLayout),
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: brand,
        loadComponent: () => import('./features/home/home').then((m) => m.Home),
      },
      {
        path: 'book',
        title: `Book a visit · ${brand}`,
        loadComponent: () => import('./features/booking/booking').then((m) => m.Booking),
      },
      {
        path: 'login',
        title: `Log in · ${brand}`,
        canActivate: [guestOnly],
        loadComponent: () => import('./features/auth/login').then((m) => m.Login),
      },
      {
        path: 'register',
        title: `Create an account · ${brand}`,
        canActivate: [guestOnly],
        loadComponent: () => import('./features/auth/register').then((m) => m.Register),
      },
      {
        path: 'account',
        title: `My visits · ${brand}`,
        canActivate: [requireRole('client')],
        loadComponent: () => import('./features/account/account').then((m) => m.Account),
      },
      {
        path: '**',
        title: `Page not found · ${brand}`,
        loadComponent: () => import('./features/not-found').then((m) => m.NotFound),
      },
    ],
  },
];
