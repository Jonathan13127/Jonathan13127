import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Request } from 'express';
import { Observable } from 'rxjs';
import type { AuthUser } from '../auth/current-user.decorator.js';
import { runAs } from './audit-context.js';

/**
 * Rend l'utilisateur authentifié (posé par JwtAuthGuard) disponible comme
 * auteur des actions journalisées pendant la requête, sans le passer
 * explicitement aux services.
 */
@Injectable()
export class AuditContextInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const user = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthUser }>().user;
    if (!user) return next.handle();

    const actor = {
      id: user.id,
      name: user.displayName,
      email: user.email,
      role: user.role,
    };
    // Le gestionnaire s'exécute à l'abonnement : on s'abonne dans le contexte.
    return new Observable((subscriber) =>
      runAs(actor, () => next.handle().subscribe(subscriber)),
    );
  }
}
