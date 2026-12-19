import { IsEnum, IsUUID } from 'class-validator';
import { type CreateGameInput, GameMode } from '@enquetes/shared';

export class CreateGameDto implements CreateGameInput {
  @IsUUID()
  caseId: string;

  @IsEnum(GameMode)
  mode: GameMode;
}
