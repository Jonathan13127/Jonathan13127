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
import { GameMode, GameStatus } from '@enquetes/shared';
import { CaseFile } from '../cases/case.entity.js';
import { User } from '../users/user.entity.js';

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

  /** Mauvaises réponses données par l'équipe. */
  @Column({ default: 0 })
  wrongAttempts: number;

  /** L'indice a été demandé (compté une seule fois pour l'équipe). */
  @Column({ default: false })
  hintUsed: boolean;

  /** Joueur qui a donné la bonne réponse. */
  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL', eager: true })
  solvedBy: User | null;

  @Column({ type: 'varchar', nullable: true })
  solvedById: string | null;

  /**
   * Points gagnés par joueur (id → points), figés à la résolution. Le détail
   * du calcul est dans le journal d'audit (événement compte.points).
   */
  @Column({ type: 'simple-json', nullable: true })
  points: Record<string, number> | null;

  @Column({ type: 'datetime', nullable: true })
  startedAt: Date | null;

  @Column({ type: 'datetime', nullable: true })
  completedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
