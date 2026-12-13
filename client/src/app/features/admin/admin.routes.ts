import type { Routes } from '@angular/router';

const brand = 'Blade & Co. admin';

export const adminRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: `Today · ${brand}`,
    loadComponent: () => import('./dashboard').then((m) => m.DashboardPage),
  },
  {
    path: 'calendar',
    title: `Calendar · ${brand}`,
    loadComponent: () => import('./calendar').then((m) => m.Calendar),
  },
  {
    path: 'services',
    title: `Services · ${brand}`,
    loadComponent: () => import('./services').then((m) => m.Services),
  },
  {
    path: 'barbers',
    title: `Barbers · ${brand}`,
    loadComponent: () => import('./barbers').then((m) => m.Barbers),
  },
  {
    path: 'barbers/:id',
    title: `Edit barber · ${brand}`,
    loadComponent: () => import('./barber-form').then((m) => m.BarberForm),
  },
  { path: '**', redirectTo: '' },
];
