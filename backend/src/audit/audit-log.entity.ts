import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { AuditEvent, AuditTargetType, Role } from '@enquetes/shared';

export type AuditDetails = Record<string, unknown>;

/**
 * Journal d'audit, en ajout seul : aucune ligne n'est modifiée ni supprimée.
 * Pas de clé étrangère : l'historique survit à la suppression du dossier ou
 * du compte, d'où les copies (libellé, nom de l'auteur) prises au moment T.
 */
@Entity('audit_log')
@Index(['targetType', 'targetId', 'occurredAt'])
export class AuditLog {
  /** Numéro croissant : donne l'ordre exact, même à la milliseconde près. */
  @PrimaryGeneratedColumn()
  id: number;

  /** Date et heure de l'événement. */
  @Index()
  @Column({ type: 'datetime' })
  occurredAt: Date;

  @Index()
  @Column({ type: 'varchar', length: 32 })
  event: AuditEvent;

  @Column({ type: 'varchar', length: 16 })
  targetType: AuditTargetType;

  /** UUID du dossier (ou du compte pour les événements de compte). */
  @Column({ type: 'varchar', length: 36 })
  targetId: string;

  /** Titre du dossier ou nom du compte au moment de l'événement. */
  @Column({ type: 'varchar', nullable: true })
  targetLabel: string | null;

  /** Auteur de l'action ; null pour une action du système (démarrage…). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  actorId: string | null;

  @Column()
  actorName: string;

  @Column({ type: 'varchar', nullable: true })
  actorEmail: string | null;

  @Column({ type: 'varchar', length: 16, nullable: true })
  actorRole: Role | null;

  /** Ce qui a changé : ancien/nouveau statut, champs modifiés, média… */
  @Column({ type: 'simple-json', nullable: true })
  details: AuditDetails | null;
}
