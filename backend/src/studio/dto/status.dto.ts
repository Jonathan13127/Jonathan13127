import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { CaseStatus, type ChangeStatusInput } from '@enquetes/shared';

export class ChangeStatusDto implements ChangeStatusInput {
  @IsEnum(CaseStatus)
  status: CaseStatus;

  /** Motif (ex. remarques du relecteur), conservé dans l'historique. */
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comment?: string;
}
