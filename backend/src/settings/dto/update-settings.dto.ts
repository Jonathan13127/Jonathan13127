import { IsBoolean, IsOptional } from 'class-validator';
import type { UpdateSettingsInput } from '@enquetes/shared';

export class UpdateSettingsDto implements UpdateSettingsInput {
  @IsOptional()
  @IsBoolean()
  coopEnabled?: boolean;
}
