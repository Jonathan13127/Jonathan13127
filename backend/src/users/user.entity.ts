import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Role } from './role.js';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  email: string;

  @Column()
  displayName: string;

  @Column({ type: 'varchar', length: 16, default: Role.User })
  role: Role;

  @Column({ select: false })
  passwordHash: string;

  @CreateDateColumn()
  createdAt: Date;
}

/** Représentation publique d'un utilisateur (jamais le hash du mot de passe). */
export interface PublicUser {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  createdAt: Date;
}

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    createdAt: user.createdAt,
  };
}

/** Version réduite pour les coéquipiers (sans e-mail). */
export interface PlayerSummary {
  id: string;
  displayName: string;
}

export function toPlayerSummary(user: User): PlayerSummary {
  return { id: user.id, displayName: user.displayName };
}
