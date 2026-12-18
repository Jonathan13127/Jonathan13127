import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { CasesService } from './cases.service.js';
import { ListCasesQuery } from './dto/list-cases.query.js';

@Controller('cases')
export class CasesController {
  constructor(private readonly cases: CasesService) {}

  @Get()
  findAll(@Query() query: ListCasesQuery) {
    return this.cases.findAll(query.difficulty);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.cases.findOne(id);
  }
}
