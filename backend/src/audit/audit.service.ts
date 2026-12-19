import {
  ForbiddenException,
  Injectable,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import {
  Between,
  DataSource,
  EntityManager,
  FindOptionsWhere,
  In,
  LessThanOrEqual,
  MoreThanOrEqual,
  Repository,
} from 'typeorm';
import {
  AUDIT_EVENT_LABELS,
  AuditEvent,
  type AuditEntryView,
  AuditTargetType,
  type Page,
  Role,
  SETTING_KEYS,
  targetTypeOf,
} from '@enquetes/shared';
import { AuditActor, currentActor } from './audit-context.js';
import { AuditDetails, AuditLog } from './audit-log.entity.js';
import { AuditQuery } from './dto/audit-query.dto.js';

export interface AuditEntry {
  event: AuditEvent;
  /** UUID du dossier ou du compte ; clé du paramètre pour un paramètre. */
  targetId: string;
  /** Titre du dossier ou nom du compte, conservé même après suppression. */
  targetLabel?: string | null;
  details?: AuditDetails | null;
  /** Par défaut, l'utilisateur de la requête en cours (voir runAs). */
  actor?: AuditActor;
}

/**
 * Journal d'audit, utilisable depuis n'importe quel service : le module est
 * global, il suffit d'injecter AuditService et d'appeler record().
 *
 * Pour que l'action et sa trace soient indissociables, appeler record() dans
 * la même transaction que la modification en passant son EntityManager :
 * si l'écriture du journal échoue, la modification est annulée.
 */
@Injectable()
export class AuditService implements OnModuleInit {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @InjectRepository(AuditLog) private readonly logs: Repository<AuditLog>,
    private readonly dataSource: DataSource,
  ) {}

  /** SQLite : interdit toute modification ou suppression du journal. */
  async onModuleInit() {
    if (this.dataSource.options.type !== 'better-sqlite3') return;
    for (const op of ['UPDATE', 'DELETE']) {
      await this.dataSource.query(
        `CREATE TRIGGER IF NOT EXISTS audit_log_no_${op.toLowerCase()}
         BEFORE ${op} ON audit_log
         BEGIN SELECT RAISE(ABORT, 'audit_log est en ajout seul'); END`,
      );
    }
  }

  async record(entry: AuditEntry, manager?: EntityManager): Promise<AuditLog> {
    const actor = entry.actor ?? currentActor();
    if (!actor) {
      // Une action sans auteur ne doit pas passer : la transaction est annulée.
      throw new Error(
        `Audit ${entry.event} : auteur inconnu (hors requête HTTP, utiliser runAs())`,
      );
    }
    const targetType = targetTypeOf(entry.event);
    const validTarget =
      targetType === AuditTargetType.Setting
        ? (SETTING_KEYS as string[]).includes(entry.targetId)
        : isUUID(entry.targetId);
    if (!validTarget) {
      throw new Error(`Audit ${entry.event} : identifiant cible invalide`);
    }
    const repo = manager ? manager.getRepository(AuditLog) : this.logs;
    const log = await repo.save(
      repo.create({
        occurredAt: new Date(),
        event: entry.event,
        targetType,
        targetId: entry.targetId,
        targetLabel: entry.targetLabel ?? null,
        actorId: actor.id,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.role,
        details: entry.details ?? null,
      }),
    );
    this.logger.debug(
      `${entry.event} ${entry.targetId} par ${actor.id ?? 'système'}`,
    );
    return log;
  }

  /** Entrées d'un événement pour une cible, des plus récentes aux plus anciennes. */
  listFor(event: AuditEvent, targetId: string): Promise<AuditLog[]> {
    return this.logs.find({
      where: { event, targetId },
      order: { id: 'DESC' },
    });
  }

  /**
   * Recherche dans le journal, du plus récent au plus ancien. Hors admin,
   * seuls les événements de dossier sont visibles.
   */
  /**
   * @param targetIds restreint la recherche à ces cibles (ex. les dossiers
   *   d'un scénariste) ; absent : pas de restriction.
   */
  async search(
    query: AuditQuery,
    viewerRole: Role,
    targetIds?: string[],
  ): Promise<Page<AuditEntryView>> {
    const limit = query.limit ?? 50;
    const offset = query.offset ?? 0;
    if (
      targetIds &&
      (targetIds.length === 0 ||
        (query.targetId && !targetIds.includes(query.targetId)))
    ) {
      return { items: [], total: 0, limit, offset };
    }
    let targetType = query.targetType;
    if (viewerRole !== Role.Admin) {
      if (
        (targetType && targetType !== AuditTargetType.Case) ||
        (query.event && targetTypeOf(query.event) !== AuditTargetType.Case)
      ) {
        throw new ForbiddenException(
          "L'historique des comptes et des paramètres est réservé aux admins",
        );
      }
      targetType = AuditTargetType.Case;
    }

    const where: FindOptionsWhere<AuditLog> = {};
    if (targetType) where.targetType = targetType;
    if (query.targetId) where.targetId = query.targetId;
    else if (targetIds) where.targetId = In(targetIds);
    if (query.event) where.event = query.event;
    if (query.actorId) where.actorId = query.actorId;
    if (query.from && query.to) {
      where.occurredAt = Between(new Date(query.from), new Date(query.to));
    } else if (query.from) {
      where.occurredAt = MoreThanOrEqual(new Date(query.from));
    } else if (query.to) {
      where.occurredAt = LessThanOrEqual(new Date(query.to));
    }

    const [rows, total] = await this.logs.findAndCount({
      where,
      // Ordre d'insertion = ordre chronologique exact.
      order: { id: 'DESC' },
      take: limit,
      skip: offset,
    });
    return { items: rows.map(toAuditView), total, limit, offset };
  }
}

export function toAuditView(log: AuditLog): AuditEntryView {
  return {
    id: log.id,
    occurredAt: log.occurredAt.toISOString(),
    event: log.event,
    eventLabel: AUDIT_EVENT_LABELS[log.event],
    targetType: log.targetType,
    targetId: log.targetId,
    targetLabel: log.targetLabel,
    actor: {
      id: log.actorId,
      name: log.actorName,
      email: log.actorEmail,
      role: log.actorRole,
    },
    details: log.details,
  };
}
