import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { User } from './models';

interface Session {
  accessToken: string;
  user: User;
}

export interface RegisterInput {
  name: string;
  email: string;
  phone: string;
  password: string;
}

/**
 * The access token lives in memory only. The refresh token is an httpOnly cookie
 * that JavaScript cannot read, so a page reload restores the session through /refresh.
 */
@Injectable({ providedIn: 'root' })
export class Auth {
  private readonly http = inject(HttpClient);
  private refreshing?: Promise<boolean>;

  readonly user = signal<User | null>(null);
  readonly ready = signal(false);
  accessToken: string | null = null;

  /** Resolves once we know whether the visitor has a session. Guards wait for it; public pages do not. */
  readonly restored = this.refresh()
    .catch(() => false)
    .finally(() => this.ready.set(true));

  login(email: string, password: string) {
    return this.start(this.http.post<Session>('/api/auth/login', { email, password }));
  }

  register(input: RegisterInput) {
    return this.start(this.http.post<Session>('/api/auth/register', input));
  }

  /** Parallel callers share one request. Resolves to false when there is no valid session. */
  refresh(): Promise<boolean> {
    this.refreshing ??= firstValueFrom(this.http.post<Session | null>('/api/auth/refresh', {}))
      .then((session) => {
        this.apply(session);
        return !!session;
      })
      .finally(() => (this.refreshing = undefined));
    return this.refreshing;
  }

  async logout() {
    await firstValueFrom(this.http.post('/api/auth/logout', {}));
    this.apply(null);
  }

  clear() {
    this.apply(null);
  }

  private async start(request: ReturnType<HttpClient['post']>) {
    const session = (await firstValueFrom(request)) as Session;
    this.apply(session);
    return session.user;
  }

  private apply(session: Session | null) {
    this.accessToken = session?.accessToken ?? null;
    this.user.set(session?.user ?? null);
  }
}

export const homeFor = (user: User) => (user.role === 'admin' ? '/admin' : '/account');
