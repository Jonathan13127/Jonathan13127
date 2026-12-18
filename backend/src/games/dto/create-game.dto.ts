import { IsEnum, IsUUID } from 'class-validator';
import { GameMode } from '../game-session.entity.js';

export class CreateGameDto {
  @IsUUID()
  caseId: string;

  @IsEnum(GameMode)
  mode: GameMode;
}
