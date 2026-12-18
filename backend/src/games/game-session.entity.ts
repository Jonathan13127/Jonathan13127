import {
  Column,
  CreateDateColumn,
  Entity,
  JoinTable,
  ManyToMany,
  ManyToOne,
  PrimaryGeneratedColumn,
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
  Failed = 'echouee',
}

/** Une partie : une enquête jouée en solo ou à plusieurs. */
@Entity('game_sessions')
export class GameSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => CaseFile, { eager: true, onDelete: 'CASCADE' })
  caseFile: CaseFile;

  @Column({ type: 'varchar', length: 8 })
  mode: GameMode;

  @Column({ type: 'varchar', length: 16, default: GameStatus.Lobby })
  status: GameStatus;

  /** Code à partager pour rejoindre une partie coop (null en solo). */
  @Column({ type: 'varchar', length: 6, nullable: true, unique: true })
  joinCode: string | null;

  @ManyToOne(() => User, { eager: true, onDelete: 'CASCADE' })
  host: User;

  @ManyToMany(() => User, { eager: true })
  @JoinTable({ name: 'game_session_players' })
  players: User[];

  @CreateDateColumn()
  createdAt: Date;
}
