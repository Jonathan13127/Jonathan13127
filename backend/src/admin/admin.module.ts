import { Module } from '@nestjs/common';
import { StudioModule } from '../studio/studio.module.js';
import { UsersModule } from '../users/users.module.js';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';

@Module({
  imports: [UsersModule, StudioModule],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
