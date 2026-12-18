import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { CaseStatus } from '../../cases/case-status.js';

export class ChangeStatusDto {
  @IsEnum(CaseStatus)
  status: CaseStatus;

  /** Motif (ex. remarques du relecteur), conservé dans l'historique. */
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comment?: string;
}
