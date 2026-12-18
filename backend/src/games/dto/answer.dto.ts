import { IsInt, IsString, MaxLength, Min, MinLength } from 'class-validator';

export class AnswerDto {
  /** Étape visée : évite qu'une réponse tardive valide l'étape suivante en coop. */
  @IsInt()
  @Min(0)
  position: number;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  answer: string;
}
