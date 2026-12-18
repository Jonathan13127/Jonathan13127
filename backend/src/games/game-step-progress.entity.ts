import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../users/user.entity.js';
import { GameSession } from './game-session.entity.js';

/** Trace de la validation d'une étape dans une partie. */
@Entity('game_step_progress')
export class GameStepProgress {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => GameSession, { onDelete: 'CASCADE' })
  game: GameSession;

  @Column()
  gameId: string;

  @Column()
  position: number;

  /** Titre de l'étape au moment de la validation (le scénario peut évoluer). */
  @Column()
  stepTitle: string;

  /** Mauvaises réponses avant la bonne. */
  @Column({ default: 0 })
  wrongAttempts: number;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL', eager: true })
  completedBy: User | null;

  @Column({ type: 'varchar', nullable: true })
  completedById: string | null;

  @CreateDateColumn()
  completedAt: Date;
}
