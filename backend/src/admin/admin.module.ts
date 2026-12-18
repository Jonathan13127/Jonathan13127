import { Module } from '@nestjs/common';
import { CasesModule } from '../cases/cases.module.js';
import { UsersModule } from '../users/users.module.js';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';

@Module({
  imports: [UsersModule, CasesModule],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
