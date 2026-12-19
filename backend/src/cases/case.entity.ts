import {
  Column,
  CreateDateColumn,
  Entity,
  JoinTable,
  ManyToMany,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { CaseAsset } from './case-asset.entity.js';
import { User } from '../users/user.entity.js';
import { CaseStatus, Difficulty, MAX_PLAYERS } from '@enquetes/shared';

/**
 * Une enquête (un « dossier ») : un texte de présentation, des médias et une
 * unique question. Les joueurs reçoivent tout le dossier au lancement de la
 * partie et la résolvent en donnant une des réponses acceptées.
 * Les médias sont rangés dans le stockage objet sous le préfixe `cases/<id>/`.
 */
@Entity('cases')
export class CaseFile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  slug: string;

  @Column()
  title: string;

  /** Accroche du catalogue, visible avant de jouer. */
  @Column('text')
  summary: string;

  /** Texte du dossier présenté aux joueurs au lancement de la partie. */
  @Column('text', { default: '' })
  briefing: string;

  /** Question unique à résoudre ; vide tant que le scénariste ne l'a pas écrite. */
  @Column('text', { default: '' })
  question: string;

  /** Réponses acceptées ; jamais envoyées aux joueurs. */
  @Column('simple-json', { default: '[]' })
  acceptedAnswers: string[];

  /** Indice optionnel, partagé avec toute l'équipe à la demande. */
  @Column('text', { nullable: true })
  hint: string | null;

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

  /**
   * Coop autorisée pour cette enquête (réglage admin). Ne joue que si le
   * paramètre global `coopEnabled` est actif : voir isCoopAvailable().
   */
  @Column({ default: true })
  coopEnabled: boolean;

  /** Voir CASE_TRANSITIONS pour les changements autorisés. */
  @Column({ type: 'varchar', length: 16, default: CaseStatus.Draft })
  status: CaseStatus;

  @OneToMany('CaseAsset', 'caseFile')
  assets: CaseAsset[];

  /**
   * Auteurs : seuls eux (et les admins) modifient le dossier. Le créateur en
   * fait partie d'office ; un compte supprimé disparaît de la liste.
   */
  @ManyToMany(() => User, { onDelete: 'CASCADE' })
  @JoinTable({
    name: 'case_authors',
    joinColumn: { name: 'caseId' },
    inverseJoinColumn: { name: 'userId' },
  })
  authors: User[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export function caseStoragePrefix(caseId: string): string {
  return `cases/${caseId}/`;
}
