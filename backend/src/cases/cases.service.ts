import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { StorageService } from '../storage/storage.service.js';
import { canAccessPremium, canEditContent, Role } from '../users/role.js';
import { AssetStatus, CaseAsset } from './case-asset.entity.js';
import { CaseStep } from './case-step.entity.js';
import { CaseFile, Difficulty } from './case.entity.js';
import { SEED_CASES } from './cases.seed.js';
import { toAssetView, toCaseSummary } from './serializers.js';

@Injectable()
export class CasesService implements OnModuleInit {
  constructor(
    @InjectRepository(CaseFile) private readonly cases: Repository<CaseFile>,
    @InjectRepository(CaseStep) private readonly steps: Repository<CaseStep>,
    @InjectRepository(CaseAsset) private readonly assets: Repository<CaseAsset>,
    private readonly storage: StorageService,
  ) {}

  async onModuleInit() {
    for (const { steps, ...seed } of SEED_CASES) {
      let caseFile = await this.cases.findOneBy({ slug: seed.slug });
      if (!caseFile) {
        caseFile = await this.cases.save(
          this.cases.create({ ...seed, isEnabled: true }),
        );
      }
      if ((await this.steps.countBy({ caseFileId: caseFile.id })) === 0) {
        await this.steps.save(
          steps.map((s, position) =>
            this.steps.create({
              ...s,
              hint: s.hint ?? null,
              position,
              caseFileId: caseFile.id,
            }),
          ),
        );
      }
    }
  }

  /** Catalogue : enquêtes activées, premium signalées comme verrouillées. */
  async listForPlayer(role: Role, difficulty?: Difficulty) {
    const list = await this.cases.find({
      where: { isEnabled: true, ...(difficulty ? { difficulty } : {}) },
      order: { estimatedMinutes: 'ASC' },
    });
    const counts = await countByCase(
      this.steps,
      list.map((c) => c.id),
    );
    return list.map((c) =>
      toCaseSummary(
        Object.assign(c, { stepCount: counts.get(c.id) ?? 0 }),
        role,
      ),
    );
  }

  async getForPlayer(id: string, role: Role) {
    const found = await this.cases.findOneBy({ id });
    if (!found || (!found.isEnabled && !canEditContent(role))) {
      throw new NotFoundException('Enquête introuvable');
    }
    const stepCount = await this.countSteps(id);
    return toCaseSummary(Object.assign(found, { stepCount }), role);
  }

  /** Vérifie qu'une partie peut être lancée sur cette enquête par ce rôle. */
  async findPlayable(id: string, role: Role): Promise<CaseFile> {
    const found = await this.cases.findOneBy({ id });
    if (!found || (!found.isEnabled && !canEditContent(role))) {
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
