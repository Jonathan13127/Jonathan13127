import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CasesModule } from '../cases/cases.module.js';
import { GameSession } from './game-session.entity.js';
import { GameStepProgress } from './game-step-progress.entity.js';
import { GamesController } from './games.controller.js';
import { GamesGateway } from './games.gateway.js';
import { GamesService } from './games.service.js';
import { UsersModule } from '../users/users.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([GameSession, GameStepProgress]),
    CasesModule,
    UsersModule,
  ],
  controllers: [GamesController],
  providers: [GamesService, GamesGateway],
})
export class GamesModule {}
