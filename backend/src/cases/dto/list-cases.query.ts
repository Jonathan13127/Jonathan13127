import { IsEnum, IsOptional } from 'class-validator';
import { Difficulty } from '@enquetes/shared';

export class ListCasesQuery {
  @IsOptional()
  @IsEnum(Difficulty)
  difficulty?: Difficulty;
}
