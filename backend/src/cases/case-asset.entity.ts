import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { AssetKind } from './asset-types.js';
import { CaseStep } from './case-step.entity.js';
import { CaseFile } from './case.entity.js';

export enum AssetStatus {
  /** URL d'envoi émise, fichier pas encore confirmé. */
  Pending = 'pending',
  Ready = 'ready',
}

/**
 * Un média (image, vidéo, texte) d'une enquête. Le fichier est dans le stockage
 * objet sous `storageKey` ; la base ne garde que ses métadonnées.
 * Sans étape, il est disponible dès le début de la partie.
 */
@Entity('case_assets')
export class CaseAsset {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => CaseFile, (c) => c.assets, { onDelete: 'CASCADE' })
  caseFile: CaseFile;

  @Column()
  caseFileId: string;

  @ManyToOne(() => CaseStep, { onDelete: 'CASCADE', nullable: true })
  step: CaseStep | null;

  @Column({ type: 'varchar', nullable: true })
  stepId: string | null;

  @Column({ unique: true })
  storageKey: string;

  @Column({ type: 'varchar', length: 8 })
  kind: AssetKind;

  @Column()
  mimeType: string;

  @Column({ default: 0 })
  size: number;

  @Column()
  title: string;

  @Column()
  originalName: string;

  @Column({ type: 'varchar', length: 8, default: AssetStatus.Pending })
  status: AssetStatus;

  @CreateDateColumn()
  createdAt: Date;
}
