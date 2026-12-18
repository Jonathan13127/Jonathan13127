import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { CasesService } from './cases.service.js';
import { ListCasesQuery } from './dto/list-cases.query.js';

@Controller('cases')
export class CasesController {
  constructor(private readonly cases: CasesService) {}

  @Get()
  findAll(@CurrentUser() user: AuthUser, @Query() query: ListCasesQuery) {
    return this.cases.listForPlayer(user.role, query.difficulty);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.cases.getForPlayer(id, user.role);
  }
}
