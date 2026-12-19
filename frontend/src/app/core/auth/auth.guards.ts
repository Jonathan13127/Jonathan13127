import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Role } from '@enquetes/shared';
import { AuthService } from './auth.service';

/** Réservé aux utilisateurs connectés. */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  if (auth.isLoggedIn()) return true;
  return inject(Router).createUrlTree(['/connexion'], {
    queryParams: { retour: state.url },
  });
};

/** Réservé aux visiteurs (pages connexion / inscription). */
export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.isLoggedIn() ? inject(Router).createUrlTree(['/tableau-de-bord']) : true;
};

/** Réservé à certains rôles (à placer après authGuard). */
export function roleGuard(...roles: Role[]): CanActivateFn {
  return () => {
    const auth = inject(AuthService);
    return auth.hasRole(...roles) ? true : inject(Router).createUrlTree(['/tableau-de-bord']);
  };
}
