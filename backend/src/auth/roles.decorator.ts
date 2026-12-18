import { SetMetadata } from '@nestjs/common';
import type { Role } from '../users/role.js';

export const ROLES_KEY = 'roles';

/** Restreint une route (ou un contrôleur) aux rôles donnés. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
