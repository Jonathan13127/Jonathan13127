import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import type { RegisterInput } from '@enquetes/shared';

export class RegisterDto implements RegisterInput {
  @IsEmail({}, { message: 'Adresse e-mail invalide' })
  @MaxLength(254)
  email: string;

  @IsString()
  @MinLength(8, { message: 'Le mot de passe doit faire au moins 8 caractères' })
  @MaxLength(128)
  password: string;

  @IsString()
  @MinLength(2, { message: 'Le pseudo doit faire au moins 2 caractères' })
  @MaxLength(32)
  displayName: string;
}
