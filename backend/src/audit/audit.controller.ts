import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { Roles } from '../auth/roles.decorator.js';
import { Role } from '../users/role.js';
import { AuditService } from './audit.service.js';
import { AuditQuery } from './dto/audit-query.dto.js';

/**
 * Lecture du journal : admins, scénaristes et relecteurs. Les événements de
 * compte (création, rôle, suppression) sont réservés aux admins.
 */
@Controller('audit')
@Roles(Role.Admin, Role.Scenarist, Role.Reviewer)
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  search(@CurrentUser() user: AuthUser, @Query() query: AuditQuery) {
    return this.audit.search(query, user.role);
  }
}
