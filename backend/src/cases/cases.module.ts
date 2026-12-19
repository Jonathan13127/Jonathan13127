import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CaseAsset } from './case-asset.entity.js';
import { CaseFile } from './case.entity.js';
import { CasesController } from './cases.controller.js';
import { CasesService } from './cases.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([CaseFile, CaseAsset])],
  controllers: [CasesController],
  providers: [CasesService],
  exports: [CasesService, TypeOrmModule],
})
export class CasesModule {}
