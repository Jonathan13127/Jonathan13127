import { HttpErrorResponse } from '@angular/common/http';

/** Extrait un message lisible d'une erreur renvoyée par l'API NestJS. */
export function errorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return 'Serveur injoignable. Réessayez plus tard.';
    const message: unknown = error.error?.message;
    if (Array.isArray(message)) return message.join(' · ');
    if (typeof message === 'string') return message;
  }
  return 'Une erreur inattendue est survenue.';
}
