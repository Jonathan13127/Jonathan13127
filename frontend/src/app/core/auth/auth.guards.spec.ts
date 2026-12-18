import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  provideRouter,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { authGuard, roleGuard } from './auth.guards';
import { AuthService } from './auth.service';

describe('authGuard', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  const run = (url: string) =>
    TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot),
    );

  it('redirige un visiteur vers /connexion avec l’URL de retour', () => {
    const result = run('/parties');
    expect(result).toBeInstanceOf(UrlTree);
    expect((result as UrlTree).toString()).toBe('/connexion?retour=%2Fparties');
  });

  it('laisse passer un utilisateur connecté', () => {
    const auth = TestBed.inject(AuthService);
    auth.login({ email: 'a@b.c', password: 'x' }).subscribe();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/auth/login')
      .flush({
        accessToken: 'jwt',
        user: { id: '1', email: 'a@b.c', displayName: 'A', role: 'user', createdAt: '' },
      });
    expect(run('/parties')).toBe(true);
    expect(localStorage.getItem('enquetes.token')).toBe('jwt');
  });
});

describe('roleGuard', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  const loginAs = (role: string) => {
    TestBed.inject(AuthService).login({ email: 'a@b.c', password: 'x' }).subscribe();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/auth/login')
      .flush({
        accessToken: 'jwt',
        user: { id: '1', email: 'a@b.c', displayName: 'A', role, createdAt: '' },
      });
  };

  const run = () =>
    TestBed.runInInjectionContext(() =>
      roleGuard('scenariste', 'admin')(
        {} as ActivatedRouteSnapshot,
        { url: '/studio' } as RouterStateSnapshot,
      ),
    );

  it('laisse passer les rôles autorisés', () => {
    loginAs('scenariste');
    expect(run()).toBe(true);
  });

  it('renvoie les autres vers le tableau de bord', () => {
    loginAs('premium');
    expect((run() as UrlTree).toString()).toBe('/tableau-de-bord');
  });
});
