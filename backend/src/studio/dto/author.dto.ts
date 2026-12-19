import { IsEmail } from 'class-validator';
import type { AddAuthorInput } from '@enquetes/shared';

export class AddAuthorDto implements AddAuthorInput {
  @IsEmail()
  email: string;
}
