import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { SYSTEM_ACTOR } from '../audit/audit-context.js';
import {
  AssetStatus,
  AuditEvent,
  canAccessPremium,
  CaseChange,
  CaseStatus,
  Difficulty,
  isStaff,
  Role,
} from '@enquetes/shared';
import { AuditService } from '../audit/audit.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { StorageService } from '../storage/storage.service.js';
import { CaseAsset } from './case-asset.entity.js';
import { CaseFile } from './case.entity.js';
import { SEED_CASES, type SeedCase } from './cases.seed.js';
import { toAssetView, toCaseSummary } from './serializers.js';

@Injectable()
export class CasesService implements OnModuleInit {
  constructor(
    @InjectRepository(CaseFile) private readonly cases: Repository<CaseFile>,
    @InjectRepository(CaseAsset) private readonly assets: Repository<CaseAsset>,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    private readonly settings: SettingsService,
  ) {}

  /**
   * Enquêtes de démonstration, publiées directement (auteur : système).
   * Une démo créée avant la question unique (sans question) est complétée.
   */
  async onModuleInit() {
    for (const seed of SEED_CASES) {
      const existing = await this.cases.findOneBy({ slug: seed.slug });
      if (existing) {
        if (!existing.question) await this.completeDemo(existing, seed);
        continue;
      }
      await this.dataSource.transaction(async (em) => {
        const caseFile = await em.save(
          em.create(CaseFile, {
            ...seed,
            hint: seed.hint ?? null,
            status: CaseStatus.Active,
          }),
        );
        await this.audit.record(
          {
            event: AuditEvent.CaseCreated,
            targetId: caseFile.id,
            targetLabel: caseFile.title,
            details: { source: 'demo', status: caseFile.status },
            actor: SYSTEM_ACTOR,
          },
          em,
        );
      });
    }
  }

  private async completeDemo(caseFile: CaseFile, seed: SeedCase) {
    await this.dataSource.transaction(async (em) => {
      await em.update(
        CaseFile,
        { id: caseFile.id },
        {
          briefing: seed.briefing,
          question: seed.question,
          acceptedAnswers: seed.acceptedAnswers,
          hint: seed.hint ?? null,
        },
      );
      await this.audit.record(
        {
          event: AuditEvent.CaseUpdated,
          targetId: caseFile.id,
          targetLabel: caseFile.title,
          details: { source: 'demo', action: CaseChange.Info },
          actor: SYSTEM_ACTOR,
        },
        em,
      );
    });
  }

  /** Catalogue : enquêtes actives, premium signalées comme verrouillées. */
  async listForPlayer(role: Role, difficulty?: Difficulty) {
    const list = await this.cases.find({
      where: {
        status: CaseStatus.Active,
        ...(difficulty ? { difficulty } : {}),
      },
      order: { estimatedMinutes: 'ASC' },
    });
    const settings = await this.settings.get();
    return list.map((c) => toCaseSummary(c, role, settings));
  }

  async getForPlayer(id: string, role: Role) {
    const found = await this.cases.findOneBy({ id });
    if (!found || !isVisibleTo(found, role)) {
      throw new NotFoundException('Enquête introuvable');
    }
    return toCaseSummary(found, role, await this.settings.get());
  }

  /** Vérifie qu'une partie peut être lancée sur cette enquête par ce rôle. */
  async findPlayable(id: string, role: Role): Promise<CaseFile> {
    const found = await this.cases.findOneBy({ id });
    if (!found || !isVisibleTo(found, role)) {
      throw new NotFoundException('Enquête introuvable');
    }
    if (found.isPremium && !canAccessPremium(role)) {
      throw new ForbiddenException('Enquête réservée aux comptes premium');
    }
    return found;
  }

  /** Médias prêts de l'enquête, tous donnés aux joueurs. */
  async assetViews(caseId: string) {
    const list = await this.assets.find({
      where: { caseFileId: caseId, status: AssetStatus.Ready },
      order: { createdAt: 'ASC' },
    });
    return Promise.all(
      list.map(async (a) =>
        toAssetView(a, await this.storage.presignDownload(a.storageKey)),
      ),
    );
  }
}

/** Nombre de lignes par enquête (médias…) pour une liste d'enquêtes. */
export async function countByCase(
  repo: Repository<CaseAsset>,
  caseIds: string[],
): Promise<Map<string, number>> {
  if (caseIds.length === 0) return new Map();
  const rows = await repo
    .createQueryBuilder('x')
    .select('x.caseFileId', 'caseId')
    .addSelect('COUNT(*)', 'count')
    .where('x.caseFileId IN (:...caseIds)', { caseIds })
    .groupBy('x.caseFileId')
    .getRawMany<{ caseId: string; count: number | string }>();
  return new Map(rows.map((r) => [r.caseId, Number(r.count)]));
}

/** Les joueurs ne voient que les enquêtes actives ; le back-office voit tout. */
function isVisibleTo(caseFile: CaseFile, role: Role): boolean {
  return caseFile.status === CaseStatus.Active || isStaff(role);
}
