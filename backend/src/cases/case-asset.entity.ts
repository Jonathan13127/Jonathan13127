import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { AssetKind, AssetStatus } from '@enquetes/shared';
import { CaseFile } from './case.entity.js';

/**
 * Un média (image, vidéo, texte) d'une enquête. Le fichier est dans le stockage
 * objet sous `storageKey` ; la base ne garde que ses métadonnées.
 * Tous les médias prêts sont donnés aux joueurs dès le début de la partie.
 */
@Entity('case_assets')
export class CaseAsset {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => CaseFile, (c) => c.assets, { onDelete: 'CASCADE' })
  caseFile: CaseFile;

  @Column()
  caseFileId: string;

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
