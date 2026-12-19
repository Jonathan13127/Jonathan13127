import { randomBytes } from 'node:crypto';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Role } from '@enquetes/shared';
import { SYSTEM_ACTOR } from '../audit/audit-context.js';
import { hashPassword } from '../auth/password.js';
import { UsersService } from './users.service.js';

export const DEFAULT_ADMIN_EMAIL = 'admin@enquetes.local';
export const DEFAULT_ADMIN_NAME = 'Administrateur';
const MIN_PASSWORD_LENGTH = 12;

/**
 * Crée un compte admin par défaut au premier démarrage (installation locale
 * ou premier déploiement), c'est-à-dire tant qu'aucun admin n'existe.
 *
 * - DEFAULT_ADMIN_EMAIL : e-mail du compte (admin@enquetes.local par défaut ;
 *   vide pour désactiver la création).
 * - DEFAULT_ADMIN_PASSWORD : mot de passe (12 caractères minimum). Absent, un
 *   mot de passe aléatoire est généré et affiché une seule fois dans les logs.
 * - DEFAULT_ADMIN_NAME : pseudo (Administrateur par défaut).
 *
 * Tourne après les onModuleInit, donc après la promotion ADMIN_EMAILS : si
 * celle-ci a fourni un admin, rien n'est créé. Si le compte existe déjà sans
 * être admin, il est promu et son mot de passe n'est pas touché.
 */
@Injectable()
export class DefaultAdminService implements OnApplicationBootstrap {
  private readonly logger = new Logger(DefaultAdminService.name);

  constructor(
    private readonly users: UsersService,
    private readonly config: ConfigService,
  ) {}

  async onApplicationBootstrap() {
    const email = this.config
      .get<string>('DEFAULT_ADMIN_EMAIL', DEFAULT_ADMIN_EMAIL)
      .trim();
    if (!email || (await this.users.hasAdmin())) return;

    const existing = await this.users.findByEmail(email);
    if (existing) {
      await this.users.setRole(existing.id, Role.Admin, SYSTEM_ACTOR);
      this.logger.warn(
        `Aucun admin : compte existant ${existing.email} promu admin`,
      );
      return;
    }

    const configured = this.config.get<string>('DEFAULT_ADMIN_PASSWORD');
    if (configured && configured.length < MIN_PASSWORD_LENGTH) {
      throw new Error(
        `DEFAULT_ADMIN_PASSWORD doit faire au moins ${MIN_PASSWORD_LENGTH} caractères`,
      );
    }
    const password = configured || randomBytes(18).toString('base64url');
    const user = await this.users.create(
      {
        email,
        displayName:
          this.config
            .get<string>('DEFAULT_ADMIN_NAME', DEFAULT_ADMIN_NAME)
            .trim()
            .slice(0, 32) || DEFAULT_ADMIN_NAME,
        passwordHash: await hashPassword(password),
      },
      { role: Role.Admin, actor: SYSTEM_ACTOR },
    );

    if (configured) {
      this.logger.warn(
        `Compte admin par défaut créé : ${user.email} (mot de passe de DEFAULT_ADMIN_PASSWORD)`,
      );
    } else {
      this.logger.warn(
        `Compte admin par défaut créé : ${user.email} / ${password} — ` +
          'mot de passe affiché une seule fois, notez-le.',
      );
    }
  }
}
