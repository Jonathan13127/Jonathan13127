import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { Roles } from '../auth/roles.decorator.js';
import { Role } from '@enquetes/shared';
import { StudioService } from '../studio/studio.service.js';
import { AdminService } from './admin.service.js';
import {
  CaseSettingsDto,
  SearchUsersQuery,
  SetRoleDto,
} from './dto/admin.dto.js';

/**
 * Gestion des comptes et réglages des enquêtes. L'activation des enquêtes
 * passe par le cycle de statut (POST /studio/cases/:id/status) ; les
 * paramètres globaux par PATCH /admin/settings (SettingsController).
 */
@Controller('admin')
@Roles(Role.Admin)
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly studio: StudioService,
  ) {}

  /** Réglages d'une enquête (ex. coop), quel que soit son statut. */
  @Patch('cases/:id/settings')
  caseSettings(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CaseSettingsDto,
  ) {
    return this.studio.updateSettings(id, dto);
  }

  @Get('users')
  users(@Query() query: SearchUsersQuery) {
    return this.admin.listUsers(query.search);
  }

  @Patch('users/:id/role')
  setRole(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetRoleDto,
  ) {
    return this.admin.setRole(me.id, id, dto.role);
  }

  @Delete('users/:id')
  @HttpCode(204)
  deleteUser(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.admin.deleteUser(me.id, id);
  }
}
