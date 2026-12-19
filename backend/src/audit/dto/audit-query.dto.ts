import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import {
  AuditEvent,
  type AuditQueryInput,
  AuditTargetType,
} from '@enquetes/shared';

export class AuditQuery implements AuditQueryInput {
  @IsOptional()
  @IsEnum(AuditTargetType)
  targetType?: AuditTargetType;

  /** UUID du dossier (ou du compte). */
  @IsOptional()
  @IsUUID()
  targetId?: string;

  @IsOptional()
  @IsEnum(AuditEvent)
  event?: AuditEvent;

  /** Auteur des actions. */
  @IsOptional()
  @IsUUID()
  actorId?: string;

  /** Date ISO 8601 incluse. */
  @IsOptional()
  @IsISO8601()
  from?: string;

  @IsOptional()
  @IsISO8601()
  to?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;
}
