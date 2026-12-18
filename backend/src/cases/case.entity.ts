import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { CaseAsset } from './case-asset.entity.js';
import type { CaseStep } from './case-step.entity.js';

export enum Difficulty {
  Easy = 'facile',
  Medium = 'moyen',
  Hard = 'difficile',
  Expert = 'expert',
}

/** Nombre maximum de joueurs dans une partie. */
export const MAX_PLAYERS = 4;

/**
 * Une enquête (un « dossier »). Ses médias sont rangés dans le stockage objet
 * sous le préfixe `cases/<id>/`.
 */
@Entity('cases')
export class CaseFile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  slug: string;

  @Column()
  title: string;

  @Column('text')
  summary: string;

  @Column({ type: 'varchar', length: 16 })
  difficulty: Difficulty;

  @Column({ default: 1 })
  minPlayers: number;

  @Column({ default: MAX_PLAYERS })
  maxPlayers: number;

  @Column({ default: 30 })
  estimatedMinutes: number;

  /** Réservée aux comptes premium (et aux rôles internes). */
  @Column({ default: false })
  isPremium: boolean;

  /** Visible et jouable par les joueurs. Seul un admin le change. */
  @Column({ default: false })
  isEnabled: boolean;

  @OneToMany('CaseStep', 'caseFile')
  steps: CaseStep[];

  @OneToMany('CaseAsset', 'caseFile')
  assets: CaseAsset[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export function caseStoragePrefix(caseId: string): string {
  return `cases/${caseId}/`;
}
