import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { guestOnly, requireRole } from './guards';
import type { Role } from './models';

@Component({ template: '' })
class Page {}

async function visit(url: string, role: Role | null) {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([
        { path: 'login', component: Page, canActivate: [guestOnly] },
        { path: 'account', component: Page, canActivate: [requireRole('client')] },
        { path: 'admin', component: Page, canActivate: [requireRole('admin')] },
      ]),
    ],
  });
  const router = TestBed.inject(Router);
  const navigation = router.navigateByUrl(url);
  await new Promise((resolve) => setTimeout(resolve));
  const user = role && { id: 1, name: 'Test', email: 't@example.com', phone: '', role };
  TestBed.inject(HttpTestingController)
    .expectOne('/api/auth/refresh')
    .flush(user && { accessToken: 'token', user });
  await navigation;
  return router.url;
}

describe('route guards', () => {
  it('sends guests to login and remembers where they were going', async () => {
    expect(await visit('/admin', null)).toBe('/login?returnUrl=%2Fadmin');
  });

  it('keeps clients out of the admin area', async () => {
    expect(await visit('/admin', 'client')).toBe('/account');
  });

  it('lets the right role in after a page reload', async () => {
    expect(await visit('/admin', 'admin')).toBe('/admin');
  });

  it('skips the login page for people who are already logged in', async () => {
    expect(await visit('/login', 'admin')).toBe('/admin');
  });
});
