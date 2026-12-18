import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

export enum Difficulty {
  Easy = 'facile',
  Medium = 'moyen',
  Hard = 'difficile',
  Expert = 'expert',
}

/** Une enquête jouable (scénario). */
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

  @Column({ default: 4 })
  maxPlayers: number;

  @Column({ default: 30 })
  estimatedMinutes: number;
}
