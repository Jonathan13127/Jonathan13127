import { IsString, MaxLength, MinLength } from 'class-validator';
import type { AnswerInput } from '@enquetes/shared';

export class AnswerDto implements AnswerInput {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  answer: string;
}
