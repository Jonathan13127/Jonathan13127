import { IsEmail, IsString, MaxLength } from 'class-validator';
import type { LoginInput } from '@enquetes/shared';

export class LoginDto implements LoginInput {
  @IsEmail({}, { message: 'Adresse e-mail invalide' })
  @MaxLength(254)
  email: string;

  @IsString()
  @MaxLength(128)
  password: string;
}
