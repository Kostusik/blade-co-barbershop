import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Auth } from './auth';
import { authInterceptor } from './auth-interceptor';

@Component({ template: '' })
class Page {}

const user = { id: 1, name: 'Test', email: 't@example.com', phone: '', role: 'client' };
const tick = () => new Promise((resolve) => setTimeout(resolve));

describe('authInterceptor', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', component: Page }]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const auth = TestBed.inject(Auth);
    http.expectOne('/api/auth/refresh').flush({ accessToken: 'old', user });
    await auth.restored;
  });

  it('refreshes an expired token once for parallel requests and repeats them', async () => {
    const client = TestBed.inject(HttpClient);
    const results = Promise.all([firstValueFrom(client.get('/api/a')), firstValueFrom(client.get('/api/b'))]);
    const unauthorized = { status: 401, statusText: 'Unauthorized' };
    http.expectOne('/api/a').flush({}, unauthorized);
    http.expectOne('/api/b').flush({}, unauthorized);
    http.expectOne('/api/auth/refresh').flush({ accessToken: 'new', user });
    await tick();

    for (const url of ['/api/a', '/api/b']) {
      const retry = http.expectOne(url);
      expect(retry.request.headers.get('Authorization')).toBe('Bearer new');
      retry.flush(url);
    }
    expect(await results).toEqual(['/api/a', '/api/b']);
  });

  it('ends the session when the refresh token is no longer valid', async () => {
    const request = firstValueFrom(TestBed.inject(HttpClient).get('/api/a')).catch((e) => e.status);
    http.expectOne('/api/a').flush({}, { status: 401, statusText: 'Unauthorized' });
    http.expectOne('/api/auth/refresh').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(await request).toBe(401);
    expect(TestBed.inject(Auth).user()).toBeNull();
  });
});
