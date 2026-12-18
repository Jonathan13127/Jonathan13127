import { IsString, Length } from 'class-validator';

export class JoinGameDto {
  @IsString()
  @Length(6, 6, { message: 'Le code fait 6 caractères' })
  code: string;
}
