import {
  ArrayMaxSize,
  IsArray,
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
import { type CaseInput, Difficulty, MAX_PLAYERS } from '@enquetes/shared';

export class CreateCaseDto implements CaseInput {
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

  @IsOptional()
  @IsString()
  @MaxLength(20000)
  briefing?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  question?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  acceptedAnswers?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  hint?: string | null;
}

export class UpdateCaseDto implements Partial<CaseInput> {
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

  @IsOptional()
  @IsString()
  @MaxLength(20000)
  briefing?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  question?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  acceptedAnswers?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  hint?: string | null;
}
