import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Like, Repository } from 'typeorm';
import { Role } from './role.js';
import { User } from './user.entity.js';

@Injectable()
export class UsersService implements OnModuleInit {
  private readonly logger = new Logger(UsersService.name);
  private readonly adminEmails: string[];

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    config: ConfigService,
  ) {
    this.adminEmails = config
      .get<string>('ADMIN_EMAILS', '')
      .split(',')
      .map(normalizeEmail)
      .filter(Boolean);
  }

  /** Promeut admin les comptes listés dans ADMIN_EMAILS (premier admin). */
  async onModuleInit() {
    if (this.adminEmails.length === 0) return;
    const result = await this.users.update(
      { email: In(this.adminEmails) },
      { role: Role.Admin },
    );
    if (result.affected) {
      this.logger.log(
        `${result.affected} compte(s) promu(s) admin via ADMIN_EMAILS`,
      );
    }
  }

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
    const email = normalizeEmail(data.email);
    const user = this.users.create({
      ...data,
      email,
      displayName: data.displayName.trim(),
      role: this.adminEmails.includes(email) ? Role.Admin : Role.User,
    });
    return this.users.save(user);
  }

  search(term?: string): Promise<User[]> {
    const like = term ? Like(`%${term.trim()}%`) : undefined;
    return this.users.find({
      where: like ? [{ email: like }, { displayName: like }] : {},
      order: { createdAt: 'DESC' },
      take: 100,
    });
  }

  async setRole(id: string, role: Role): Promise<User | null> {
    await this.users.update({ id }, { role });
    return this.findById(id);
  }
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
