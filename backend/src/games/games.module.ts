import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CasesModule } from '../cases/cases.module.js';
import { GameSession } from './game-session.entity.js';
import { GameStepProgress } from './game-step-progress.entity.js';
import { GamesController } from './games.controller.js';
import { GamesService } from './games.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([GameSession, GameStepProgress]),
    CasesModule,
  ],
  controllers: [GamesController],
  providers: [GamesService],
})
export class GamesModule {}
