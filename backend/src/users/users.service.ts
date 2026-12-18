import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './user.entity.js';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  findById(id: string): Promise<User | null> {
    return this.users.findOne({ where: { id } });
  }

  findByEmail(email: string): Promise<User | null> {
    return this.users.findOne({ where: { email: normalizeEmail(email) } });
  }

  /** Inclut le hash du mot de passe, exclu par défaut des requêtes. */
  findByEmailWithPassword(email: string): Promise<User | null> {
    return this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email: normalizeEmail(email) })
      .getOne();
  }

  create(data: {
    email: string;
    displayName: string;
    passwordHash: string;
  }): Promise<User> {
    const user = this.users.create({
      ...data,
      email: normalizeEmail(data.email),
      displayName: data.displayName.trim(),
    });
    return this.users.save(user);
  }
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
