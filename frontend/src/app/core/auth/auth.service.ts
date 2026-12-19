import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom, Observable, tap } from 'rxjs';
import {
  AuthResponse,
  canEditContent,
  LoginInput,
  PublicUser,
  RegisterInput,
  Role,
} from '@enquetes/shared';

const TOKEN_KEY = 'enquetes.token';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly _user = signal<PublicUser | null>(null);
  private _token: string | null = localStorage.getItem(TOKEN_KEY);

  readonly user = this._user.asReadonly();
  readonly isLoggedIn = computed(() => this._user() !== null);
  readonly role = computed(() => this._user()?.role ?? null);
  readonly isAdmin = computed(() => this.role() === 'admin');
  readonly canEditContent = computed(() => {
    const role = this.role();
    return !!role && canEditContent(role);
  });
  readonly hasPremiumAccess = computed(() => !!this.role() && this.role() !== 'user');

  hasRole(...roles: Role[]): boolean {
    const role = this.role();
    return role !== null && roles.includes(role);
  }

  get token(): string | null {
    return this._token;
  }

  /** Au démarrage : restaure la session si un jeton valide est stocké. */
  async restoreSession(): Promise<void> {
    if (!this._token) return;
    try {
      this._user.set(await firstValueFrom(this.http.get<PublicUser>('/api/auth/me')));
    } catch {
      this.clearSession();
    }
  }

  register(data: RegisterInput): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>('/api/auth/register', data)
      .pipe(tap((res) => this.startSession(res)));
  }

  login(data: LoginInput): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>('/api/auth/login', data)
      .pipe(tap((res) => this.startSession(res)));
  }

  /** Recharge le profil (ex. après un changement de rôle). */
  refreshUser(): Observable<PublicUser> {
    return this.http.get<PublicUser>('/api/auth/me').pipe(tap((user) => this._user.set(user)));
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
