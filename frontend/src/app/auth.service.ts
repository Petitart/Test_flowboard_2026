import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { UserAccount } from './models';

export type AuthUser = UserAccount;

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  readonly user = signal<AuthUser | null>(null);

  async restoreSession(): Promise<void> {
    const user = await firstValueFrom(this.http.get<AuthUser | null>('/api/auth/me/'));
    this.user.set(user);
  }

  async login(username: string, password: string): Promise<void> {
    await firstValueFrom(this.http.get('/api/auth/csrf/'));
    const user = await firstValueFrom(
      this.http.post<AuthUser>('/api/auth/login/', { username, password }),
    );
    this.user.set(user);
  }

  async register(username: string, password: string, passwordConfirmation: string): Promise<void> {
    await firstValueFrom(this.http.get('/api/auth/csrf/'));
    const user = await firstValueFrom(
      this.http.post<AuthUser>('/api/auth/register/', {
        username,
        password,
        password_confirmation: passwordConfirmation,
      }),
    );
    this.user.set(user);
  }

  async logout(): Promise<void> {
    await firstValueFrom(this.http.post<void>('/api/auth/logout/', {}));
    this.user.set(null);
  }
}
