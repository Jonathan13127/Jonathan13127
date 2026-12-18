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
import { Role } from '../users/role.js';
import { AdminService } from './admin.service.js';
import { SearchUsersQuery, SetRoleDto } from './dto/admin.dto.js';

/**
 * Gestion des comptes. L'activation des enquêtes passe par le cycle de statut
 * (POST /studio/cases/:id/status).
 */
@Controller('admin')
@Roles(Role.Admin)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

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
