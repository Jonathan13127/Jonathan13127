import { Controller, Get, Query } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { Roles } from '../auth/roles.decorator.js';
import { Role } from '@enquetes/shared';
import { authoredCaseIds } from '../studio/studio.service.js';
import { AuditService } from './audit.service.js';
import { AuditQuery } from './dto/audit-query.dto.js';

/**
 * Lecture du journal : admins, scénaristes, relecteurs et éditeurs. Les événements de
 * compte (création, rôle, suppression) sont réservés aux admins, et un
 * scénariste ne voit que l'historique des dossiers dont il est auteur.
 */
@Controller('audit')
@Roles(Role.Admin, Role.Scenarist, Role.Reviewer, Role.Editor)
export class AuditController {
  constructor(
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
  ) {}

  @Get()
  async search(@CurrentUser() user: AuthUser, @Query() query: AuditQuery) {
    const targetIds =
      user.role === Role.Scenarist
        ? await authoredCaseIds(this.dataSource, user.id)
        : undefined;
    return this.audit.search(query, user.role, targetIds);
  }
}
