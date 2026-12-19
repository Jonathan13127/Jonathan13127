import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/** Un paramètre global (clé → valeur JSON). Absent : valeur par défaut. */
@Entity('app_settings')
export class AppSetting {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  key: string;

  @Column('simple-json')
  value: unknown;

  @UpdateDateColumn()
  updatedAt: Date;
}
