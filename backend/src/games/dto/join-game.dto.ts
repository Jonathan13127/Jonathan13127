import { IsString, Length } from 'class-validator';
import type { JoinGameInput } from '@enquetes/shared';

export class JoinGameDto implements JoinGameInput {
  @IsString()
  @Length(6, 6, { message: 'Le code fait 6 caractères' })
  code: string;
}
