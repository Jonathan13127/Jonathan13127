import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { Role } from '../../users/role.js';

export class SetRoleDto {
  @IsEnum(Role)
  role: Role;
}

export class SearchUsersQuery {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}
