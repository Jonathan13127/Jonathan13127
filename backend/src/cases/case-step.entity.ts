import {
  Column,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { CaseFile } from './case.entity.js';

/**
 * Une étape d'enquête. Les joueurs la débloquent dans l'ordre (`position`)
 * et la valident en donnant une des réponses acceptées.
 */
@Entity('case_steps')
@Index(['caseFile', 'position'])
export class CaseStep {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => CaseFile, (c) => c.steps, { onDelete: 'CASCADE' })
  caseFile: CaseFile;

  @Column()
  caseFileId: string;

  /** Ordre de l'étape, à partir de 0. */
  @Column()
  position: number;

  @Column()
  title: string;

  /** Texte présenté aux joueurs à l'ouverture de l'étape. */
  @Column('text', { default: '' })
  briefing: string;

  /** Question à laquelle répondre pour valider l'étape. */
  @Column('text')
  question: string;

  /** Réponses acceptées ; jamais envoyées aux joueurs. */
  @Column('simple-json')
  acceptedAnswers: string[];

  /** Indice optionnel affiché à la demande. */
  @Column('text', { nullable: true })
  hint: string | null;
}
