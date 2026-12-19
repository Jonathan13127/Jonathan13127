import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import type { ReorderStepsInput, StepInput } from '@enquetes/shared';

export class CreateStepDto implements StepInput {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  briefing?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(500)
  question: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Au moins une réponse acceptée' })
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(200, { each: true })
  acceptedAnswers: string[];

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  hint?: string | null;
}

export class UpdateStepDto implements Partial<StepInput> {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  briefing?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  question?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1, { message: 'Au moins une réponse acceptée' })
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(200, { each: true })
  acceptedAnswers?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  hint?: string | null;
}

export class ReorderStepsDto implements ReorderStepsInput {
  @IsArray()
  @IsUUID('all', { each: true })
  stepIds: string[];
}
