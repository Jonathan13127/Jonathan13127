import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom, Observable, tap } from 'rxjs';
import { AuthResponse, User } from '../models';

const TOKEN_KEY = 'enquetes.token';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly _user = signal<User | null>(null);
  private _token: string | null = localStorage.getItem(TOKEN_KEY);

  readonly user = this._user.asReadonly();
  readonly isLoggedIn = computed(() => this._user() !== null);

  get token(): string | null {
    return this._token;
  }

  /** Au démarrage : restaure la session si un jeton valide est stocké. */
  async restoreSession(): Promise<void> {
    if (!this._token) return;
    try {
      this._user.set(await firstValueFrom(this.http.get<User>('/api/auth/me')));
    } catch {
      this.clearSession();
    }
  }

  register(data: {
    email: string;
    password: string;
    displayName: string;
  }): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>('/api/auth/register', data)
      .pipe(tap((res) => this.startSession(res)));
  }

  login(data: { email: string; password: string }): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>('/api/auth/login', data)
      .pipe(tap((res) => this.startSession(res)));
  }

  logout(): void {
    this.clearSession();
    void this.router.navigateByUrl('/connexion');
  }

  private startSession(res: AuthResponse): void {
    this._token = res.accessToken;
    localStorage.setItem(TOKEN_KEY, res.accessToken);
    this._user.set(res.user);
  }

  clearSession(): void {
    this._token = null;
    localStorage.removeItem(TOKEN_KEY);
    this._user.set(null);
  }
}
