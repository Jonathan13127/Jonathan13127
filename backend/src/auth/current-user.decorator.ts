import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { Role } from '@enquetes/shared';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: Role;
}

export interface JwtPayload {
  sub: string;
  email: string;
}

/** Injecte l'utilisateur authentifié (posé par JwtAuthGuard). */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser =>
    ctx.switchToHttp().getRequest<Request & { user: AuthUser }>().user,
);
