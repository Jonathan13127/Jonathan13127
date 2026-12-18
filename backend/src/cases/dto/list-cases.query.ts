import { IsEnum, IsOptional } from 'class-validator';
import { Difficulty } from '../case.entity.js';

export class ListCasesQuery {
  @IsOptional()
  @IsEnum(Difficulty)
  difficulty?: Difficulty;
}
