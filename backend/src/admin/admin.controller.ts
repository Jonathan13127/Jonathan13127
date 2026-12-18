import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { Roles } from '../auth/roles.decorator.js';
import { Role } from '../users/role.js';
import { AdminService } from './admin.service.js';
import {
  SearchUsersQuery,
  SetCaseEnabledDto,
  SetRoleDto,
} from './dto/admin.dto.js';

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

  @Patch('cases/:id')
  setCaseEnabled(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetCaseEnabledDto,
  ) {
    return this.admin.setCaseEnabled(id, dto.isEnabled);
  }
}
