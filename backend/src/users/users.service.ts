import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Like, Not, Repository } from 'typeorm';
import { SYSTEM_ACTOR, type AuditActor } from '../audit/audit-context.js';
import { AuditEvent, Role } from '@enquetes/shared';
import { AuditService } from '../audit/audit.service.js';
import { User } from './user.entity.js';

@Injectable()
export class UsersService implements OnModuleInit {
  private readonly logger = new Logger(UsersService.name);
  private readonly adminEmails: string[];

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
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
    const toPromote = await this.users.findBy({
      email: In(this.adminEmails),
      role: Not(Role.Admin),
    });
    for (const user of toPromote) {
      await this.setRole(user.id, Role.Admin, SYSTEM_ACTOR);
    }
    if (toPromote.length) {
      this.logger.log(
        `${toPromote.length} compte(s) promu(s) admin via ADMIN_EMAILS`,
      );
    }
  }

  hasAdmin(): Promise<boolean> {
    return this.users.existsBy({ role: Role.Admin });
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

  /**
   * Crée le compte. Sans `actor`, son auteur dans le journal est le nouvel
   * inscrit lui-même. Sans `role`, il est admin s'il figure dans ADMIN_EMAILS,
   * joueur sinon.
   */
  create(
    data: { email: string; displayName: string; passwordHash: string },
    options: { role?: Role; actor?: AuditActor } = {},
  ): Promise<User> {
    const email = normalizeEmail(data.email);
    return this.dataSource.transaction(async (em) => {
      const user = await em.save(
        em.create(User, {
          ...data,
          email,
          displayName: data.displayName.trim(),
          role:
            options.role ??
            (this.adminEmails.includes(email) ? Role.Admin : Role.User),
        }),
      );
      await this.audit.record(
        {
          event: AuditEvent.AccountCreated,
          targetId: user.id,
          targetLabel: user.displayName,
          details: { role: user.role },
          actor: options.actor ?? {
            id: user.id,
            name: user.displayName,
            email: user.email,
            role: user.role,
          },
        },
        em,
      );
      return user;
    });
  }

  search(term?: string): Promise<User[]> {
    const like = term ? Like(`%${term.trim()}%`) : undefined;
    return this.users.find({
      where: like ? [{ email: like }, { displayName: like }] : {},
      order: { createdAt: 'DESC' },
      take: 100,
    });
  }

  /** Change le rôle et le journalise. Null si le compte n'existe pas. */
  async setRole(
    id: string,
    role: Role,
    actor?: AuditActor,
  ): Promise<User | null> {
    return this.dataSource.transaction(async (em) => {
      const user = await em.findOneBy(User, { id });
      if (!user) return null;
      if (user.role === role) return user;
      const from = user.role;
      user.role = role;
      await em.save(user);
      await this.audit.record(
        {
          event: AuditEvent.RoleChanged,
          targetId: user.id,
          targetLabel: user.displayName,
          details: { from, to: role },
          actor,
        },
        em,
      );
      return user;
    });
  }

  /**
   * Supprime le compte et le journalise. Les parties qu'il héberge sont
   * supprimées avec lui ; ses étapes résolues restent, sans auteur.
   */
  async remove(id: string): Promise<User | null> {
    return this.dataSource.transaction(async (em) => {
      const user = await em.findOneBy(User, { id });
      if (!user) return null;
      await em.delete(User, { id });
      await this.audit.record(
        {
          event: AuditEvent.AccountDeleted,
          targetId: user.id,
          targetLabel: user.displayName,
          details: { email: user.email, role: user.role },
        },
        em,
      );
      return user;
    });
  }
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
