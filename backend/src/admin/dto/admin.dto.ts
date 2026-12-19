import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import {
  type CaseSettingsInput,
  Role,
  type SetRoleInput,
} from '@enquetes/shared';

export class SetRoleDto implements SetRoleInput {
  @IsEnum(Role)
  role: Role;
}

export class SearchUsersQuery {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class CaseSettingsDto implements CaseSettingsInput {
  @IsOptional()
  @IsBoolean()
  coopEnabled?: boolean;
}
