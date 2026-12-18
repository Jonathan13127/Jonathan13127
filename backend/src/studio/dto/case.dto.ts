import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Difficulty, MAX_PLAYERS } from '../../cases/case.entity.js';

export class CreateCaseDto {
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  title: string;

  @IsString()
  @MaxLength(2000)
  summary: string;

  @IsEnum(Difficulty)
  difficulty: Difficulty;

  @IsInt()
  @Min(1)
  @Max(MAX_PLAYERS)
  minPlayers: number;

  @IsInt()
  @Min(1)
  @Max(MAX_PLAYERS)
  maxPlayers: number;

  @IsInt()
  @Min(5)
  @Max(600)
  estimatedMinutes: number;

  @IsOptional()
  @IsBoolean()
  isPremium?: boolean;
}

export class UpdateCaseDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  summary?: string;

  @IsOptional()
  @IsEnum(Difficulty)
  difficulty?: Difficulty;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_PLAYERS)
  minPlayers?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_PLAYERS)
  maxPlayers?: number;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(600)
  estimatedMinutes?: number;

  @IsOptional()
  @IsBoolean()
  isPremium?: boolean;
}
