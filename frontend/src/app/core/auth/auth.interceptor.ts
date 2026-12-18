import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';

/** Ajoute le JWT aux appels API et renvoie vers la connexion si la session a expiré. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const token = auth.token;

  const request =
    token && req.url.startsWith('/api/')
      ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
      : req;

  return next(request).pipe(
    catchError((error: unknown) => {
      const isAuthCall =
        req.url.startsWith('/api/auth/login') || req.url.startsWith('/api/auth/register');
      if (error instanceof HttpErrorResponse && error.status === 401 && token && !isAuthCall) {
        auth.clearSession();
        void router.navigate(['/connexion'], { queryParams: { expiree: 1 } });
      }
      return throwError(() => error);
    }),
  );
};
