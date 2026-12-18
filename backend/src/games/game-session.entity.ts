import {
  Column,
  CreateDateColumn,
  Entity,
  JoinTable,
  ManyToMany,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { CaseFile } from '../cases/case.entity.js';
import { User } from '../users/user.entity.js';

export enum GameMode {
  Solo = 'solo',
  Coop = 'coop',
}

export enum GameStatus {
  Lobby = 'lobby',
  InProgress = 'en_cours',
  Solved = 'resolue',
  Abandoned = 'abandonnee',
}

/** Une partie : une enquête jouée en solo ou à plusieurs (4 max). */
@Entity('game_sessions')
export class GameSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => CaseFile, { eager: true, onDelete: 'CASCADE' })
  caseFile: CaseFile;

  @Column()
  caseFileId: string;

  @Column({ type: 'varchar', length: 8 })
  mode: GameMode;

  @Column({ type: 'varchar', length: 16, default: GameStatus.Lobby })
  status: GameStatus;

  /** Code à partager pour rejoindre une partie coop (null en solo). */
  @Column({ type: 'varchar', length: 6, nullable: true, unique: true })
  joinCode: string | null;

  @ManyToOne(() => User, { eager: true, onDelete: 'CASCADE' })
  host: User;

  @Column()
  hostId: string;

  @ManyToMany(() => User, { eager: true })
  @JoinTable({ name: 'game_session_players' })
  players: User[];

  /** Index de l'étape en cours (= nombre d'étapes validées). */
  @Column({ default: 0 })
  currentStep: number;

  /** Mauvaises réponses données sur l'étape en cours. */
  @Column({ default: 0 })
  currentStepAttempts: number;

  @Column({ default: 0 })
  hintsUsed: number;

  @Column({ type: 'datetime', nullable: true })
  startedAt: Date | null;

  @Column({ type: 'datetime', nullable: true })
  completedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
