import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, Repository } from 'typeorm';
import { SYSTEM_ACTOR } from '../audit/audit-context.js';
import {
  AssetStatus,
  AuditEvent,
  canAccessPremium,
  CaseStatus,
  Difficulty,
  isStaff,
  Role,
} from '@enquetes/shared';
import { AuditService } from '../audit/audit.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { StorageService } from '../storage/storage.service.js';
import { CaseAsset } from './case-asset.entity.js';
import { CaseStep } from './case-step.entity.js';
import { CaseFile } from './case.entity.js';
import { SEED_CASES } from './cases.seed.js';
import { toAssetView, toCaseSummary } from './serializers.js';

@Injectable()
export class CasesService implements OnModuleInit {
  constructor(
    @InjectRepository(CaseFile) private readonly cases: Repository<CaseFile>,
    @InjectRepository(CaseStep) private readonly steps: Repository<CaseStep>,
    @InjectRepository(CaseAsset) private readonly assets: Repository<CaseAsset>,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    private readonly settings: SettingsService,
  ) {}

  /** Enquêtes de démonstration, publiées directement (auteur : système). */
  async onModuleInit() {
    for (const { steps, ...seed } of SEED_CASES) {
      if (await this.cases.existsBy({ slug: seed.slug })) continue;
      await this.dataSource.transaction(async (em) => {
        const caseFile = await em.save(
          em.create(CaseFile, { ...seed, status: CaseStatus.Active }),
        );
        await em.save(
          steps.map((s, position) =>
            em.create(CaseStep, {
              ...s,
              hint: s.hint ?? null,
              position,
              caseFileId: caseFile.id,
            }),
          ),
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

  /** Catalogue : enquêtes actives, premium signalées comme verrouillées. */
  async listForPlayer(role: Role, difficulty?: Difficulty) {
    const list = await this.cases.find({
      where: {
        status: CaseStatus.Active,
        ...(difficulty ? { difficulty } : {}),
      },
      order: { estimatedMinutes: 'ASC' },
    });
    const counts = await countByCase(
      this.steps,
      list.map((c) => c.id),
    );
    const settings = await this.settings.get();
    return list.map((c) =>
      toCaseSummary(
        Object.assign(c, { stepCount: counts.get(c.id) ?? 0 }),
        role,
        settings,
      ),
    );
  }

  async getForPlayer(id: string, role: Role) {
    const found = await this.cases.findOneBy({ id });
    if (!found || !isVisibleTo(found, role)) {
      throw new NotFoundException('Enquête introuvable');
    }
    const stepCount = await this.countSteps(id);
    return toCaseSummary(
      Object.assign(found, { stepCount }),
      role,
      await this.settings.get(),
    );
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

  stepsOf(caseId: string): Promise<CaseStep[]> {
    return this.steps.find({
      where: { caseFileId: caseId },
      order: { position: 'ASC' },
    });
  }

  countSteps(caseId: string): Promise<number> {
    return this.steps.countBy({ caseFileId: caseId });
  }

  /** Médias prêts de l'enquête : communs + ceux des étapes données. */
  async assetViews(caseId: string, stepIds: string[]) {
    const list = await this.assets.find({
      where: [
        { caseFileId: caseId, stepId: IsNull(), status: AssetStatus.Ready },
        ...(stepIds.length
          ? [
              {
                caseFileId: caseId,
                stepId: In(stepIds),
                status: AssetStatus.Ready,
              },
            ]
          : []),
      ],
      order: { createdAt: 'ASC' },
    });
    return Promise.all(
      list.map(async (a) =>
        toAssetView(a, await this.storage.presignDownload(a.storageKey)),
      ),
    );
  }
}

/** Nombre de lignes par enquête (étapes, médias…) pour une liste d'enquêtes. */
export async function countByCase(
  repo: Repository<CaseStep> | Repository<CaseAsset>,
  caseIds: string[],
): Promise<Map<string, number>> {
  if (caseIds.length === 0) return new Map();
  const rows = await (repo as Repository<CaseStep>)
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
