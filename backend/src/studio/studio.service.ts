import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { DataSource, Repository } from 'typeorm';
import { ALLOWED_MIME_TYPES } from '../cases/asset-types.js';
import { AssetStatus, CaseAsset } from '../cases/case-asset.entity.js';
import { CaseStep } from '../cases/case-step.entity.js';
import { CaseFile, caseStoragePrefix } from '../cases/case.entity.js';
import { countByCase } from '../cases/cases.service.js';
import { toAssetView, toStudioStep } from '../cases/serializers.js';
import { StorageService } from '../storage/storage.service.js';
import { CreateCaseDto, UpdateCaseDto } from './dto/case.dto.js';
import { RequestUploadDto, UpdateAssetDto } from './dto/asset.dto.js';
import { CreateStepDto, UpdateStepDto } from './dto/step.dto.js';

@Injectable()
export class StudioService {
  constructor(
    @InjectRepository(CaseFile) private readonly cases: Repository<CaseFile>,
    @InjectRepository(CaseStep) private readonly steps: Repository<CaseStep>,
    @InjectRepository(CaseAsset) private readonly assets: Repository<CaseAsset>,
    private readonly storage: StorageService,
    private readonly dataSource: DataSource,
  ) {}

  // ---------- Enquêtes ----------

  async list() {
    const list = await this.cases.find({ order: { updatedAt: 'DESC' } });
    const ids = list.map((c) => c.id);
    const [steps, assets] = await Promise.all([
      countByCase(this.steps, ids),
      countByCase(this.assets, ids),
    ]);
    return list.map((c) =>
      toStudioCaseSummary(
        Object.assign(c, {
          stepCount: steps.get(c.id) ?? 0,
          assetCount: assets.get(c.id) ?? 0,
        }),
      ),
    );
  }

  async get(id: string) {
    const caseFile = await this.findCase(id);
    const [steps, assets] = await Promise.all([
      this.steps.find({
        where: { caseFileId: id },
        order: { position: 'ASC' },
      }),
      this.assets.find({
        where: { caseFileId: id },
        order: { createdAt: 'ASC' },
      }),
    ]);
    return {
      ...toStudioCaseSummary(
        Object.assign(caseFile, {
          stepCount: steps.length,
          assetCount: assets.length,
        }),
      ),
      steps: steps.map(toStudioStep),
      assets: await Promise.all(
        assets.map(async (a) =>
          toAssetView(
            a,
            a.status === AssetStatus.Ready
              ? await this.storage.presignDownload(a.storageKey)
              : null,
          ),
        ),
      ),
    };
  }

  async create(dto: CreateCaseDto) {
    assertPlayers(dto.minPlayers, dto.maxPlayers);
    const caseFile = await this.cases.save(
      this.cases.create({
        title: dto.title,
        summary: dto.summary,
        difficulty: dto.difficulty,
        minPlayers: dto.minPlayers,
        maxPlayers: dto.maxPlayers,
        estimatedMinutes: dto.estimatedMinutes,
        isPremium: dto.isPremium ?? false,
        isEnabled: false,
        slug: await this.uniqueSlug(dto.title),
      }),
    );
    return this.get(caseFile.id);
  }

  async update(id: string, dto: UpdateCaseDto) {
    const caseFile = await this.findCase(id);
    assertPlayers(
      dto.minPlayers ?? caseFile.minPlayers,
      dto.maxPlayers ?? caseFile.maxPlayers,
    );
    Object.assign(caseFile, dto);
    await this.cases.save(caseFile);
    return this.get(id);
  }

  async remove(id: string) {
    const caseFile = await this.findCase(id);
    if (caseFile.isEnabled) {
      throw new ConflictException(
        "Une enquête activée ne peut pas être supprimée : demandez d'abord sa désactivation",
      );
    }
    await this.storage.deletePrefix(caseStoragePrefix(id));
    await this.cases.delete({ id });
  }

  // ---------- Étapes ----------

  async addStep(caseId: string, dto: CreateStepDto) {
    await this.findCase(caseId);
    const position = await this.steps.countBy({ caseFileId: caseId });
    const step = await this.steps.save(
      this.steps.create({
        title: dto.title,
        question: dto.question,
        acceptedAnswers: dto.acceptedAnswers,
        briefing: dto.briefing ?? '',
        hint: dto.hint || null,
        caseFileId: caseId,
        position,
      }),
    );
    await this.touch(caseId);
    return toStudioStep(step);
  }

  async updateStep(stepId: string, dto: UpdateStepDto) {
    const step = await this.findStep(stepId);
    Object.assign(step, dto);
    if (dto.hint !== undefined) step.hint = dto.hint || null;
    await this.steps.save(step);
    await this.touch(step.caseFileId);
    return toStudioStep(step);
  }

  async removeStep(stepId: string) {
    const step = await this.findStep(stepId);
    const stepAssets = await this.assets.findBy({ stepId });
    await Promise.all(stepAssets.map((a) => this.storage.delete(a.storageKey)));
    await this.dataSource.transaction(async (em) => {
      await em.delete(CaseAsset, { stepId });
      await em.delete(CaseStep, { id: stepId });
      await em
        .createQueryBuilder()
        .update(CaseStep)
        .set({ position: () => 'position - 1' })
        .where('caseFileId = :caseId AND position > :position', {
          caseId: step.caseFileId,
          position: step.position,
        })
        .execute();
    });
    await this.touch(step.caseFileId);
  }

  async reorderSteps(caseId: string, stepIds: string[]) {
    const current = await this.steps.findBy({ caseFileId: caseId });
    const known = new Set(current.map((s) => s.id));
    if (
      stepIds.length !== current.length ||
      new Set(stepIds).size !== stepIds.length ||
      !stepIds.every((id) => known.has(id))
    ) {
      throw new BadRequestException(
        "La liste doit contenir toutes les étapes de l'enquête",
      );
    }
    await this.dataSource.transaction(async (em) => {
      for (const [position, id] of stepIds.entries()) {
        await em.update(CaseStep, { id }, { position });
      }
    });
    await this.touch(caseId);
    return this.get(caseId);
  }

  // ---------- Médias ----------

  /**
   * Réserve un emplacement et renvoie une URL d'envoi présignée. Le navigateur
   * envoie le fichier directement au stockage, puis appelle confirmAsset().
   */
  async requestUpload(caseId: string, dto: RequestUploadDto) {
    await this.findCase(caseId);
    const type = ALLOWED_MIME_TYPES[dto.mimeType];
    if (dto.size > type.maxSize) {
      throw new BadRequestException(
        `Fichier trop volumineux (max ${Math.round(type.maxSize / 1024 / 1024)} Mo)`,
      );
    }
    if (dto.stepId) await this.findStep(dto.stepId, caseId);

    const id = randomUUID();
    const asset = await this.assets.save(
      this.assets.create({
        id,
        caseFileId: caseId,
        stepId: dto.stepId ?? null,
        storageKey: `${caseStoragePrefix(caseId)}${id}${type.extension}`,
        kind: type.kind,
        mimeType: dto.mimeType,
        size: dto.size,
        originalName: dto.fileName,
        title: dto.title?.trim() || dto.fileName,
        status: AssetStatus.Pending,
      }),
    );
    return {
      asset: toAssetView(asset, null),
      uploadUrl: await this.storage.presignUpload(
        asset.storageKey,
        asset.mimeType,
      ),
      /** En-têtes à envoyer avec le PUT. */
      uploadHeaders: { 'Content-Type': asset.mimeType },
    };
  }

  /** Vérifie que le fichier est bien arrivé et conforme, puis le rend disponible. */
  async confirmAsset(assetId: string) {
    const asset = await this.findAsset(assetId);
    const info = await this.storage.head(asset.storageKey);
    if (!info)
      throw new BadRequestException('Fichier non reçu par le stockage');

    const type = ALLOWED_MIME_TYPES[asset.mimeType];
    if (
      info.size > type.maxSize ||
      (info.contentType && info.contentType !== asset.mimeType)
    ) {
      await this.storage.delete(asset.storageKey);
      await this.assets.delete({ id: asset.id });
      throw new BadRequestException(
        'Fichier refusé : taille ou type non conforme',
      );
    }
    asset.size = info.size;
    asset.status = AssetStatus.Ready;
    await this.assets.save(asset);
    await this.touch(asset.caseFileId);
    return toAssetView(
      asset,
      await this.storage.presignDownload(asset.storageKey),
    );
  }

  async updateAsset(assetId: string, dto: UpdateAssetDto) {
    const asset = await this.findAsset(assetId);
    if (dto.title !== undefined) asset.title = dto.title.trim();
    if (dto.stepId !== undefined) {
      if (dto.stepId) await this.findStep(dto.stepId, asset.caseFileId);
      asset.stepId = dto.stepId;
    }
    await this.assets.save(asset);
    return toAssetView(
      asset,
      asset.status === AssetStatus.Ready
        ? await this.storage.presignDownload(asset.storageKey)
        : null,
    );
  }

  async removeAsset(assetId: string) {
    const asset = await this.findAsset(assetId);
    await this.storage.delete(asset.storageKey);
    await this.assets.delete({ id: asset.id });
    await this.touch(asset.caseFileId);
  }

  // ---------- Utilitaires ----------

  private async findCase(id: string) {
    const found = await this.cases.findOneBy({ id });
    if (!found) throw new NotFoundException('Enquête introuvable');
    return found;
  }

  private async findStep(id: string, caseId?: string) {
    const found = await this.steps.findOneBy({ id });
    if (!found || (caseId && found.caseFileId !== caseId)) {
      throw new NotFoundException('Étape introuvable');
    }
    return found;
  }

  private async findAsset(id: string) {
    const found = await this.assets.findOneBy({ id });
    if (!found) throw new NotFoundException('Média introuvable');
    return found;
  }

  private touch(caseId: string) {
    return this.cases.update({ id: caseId }, { updatedAt: new Date() });
  }

  private async uniqueSlug(title: string): Promise<string> {
    const base =
      title
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 60) || 'enquete';
    let slug = base;
    for (let i = 2; await this.cases.existsBy({ slug }); i++)
      slug = `${base}-${i}`;
    return slug;
  }
}

function assertPlayers(min: number, max: number) {
  if (min > max) {
    throw new BadRequestException(
      'Le nombre minimum de joueurs dépasse le maximum',
    );
  }
}

function toStudioCaseSummary(
  c: CaseFile & { stepCount?: number; assetCount?: number },
) {
  return {
    id: c.id,
    slug: c.slug,
    title: c.title,
    summary: c.summary,
    difficulty: c.difficulty,
    minPlayers: c.minPlayers,
    maxPlayers: c.maxPlayers,
    estimatedMinutes: c.estimatedMinutes,
    isPremium: c.isPremium,
    isEnabled: c.isEnabled,
    stepCount: c.stepCount ?? 0,
    assetCount: c.assetCount ?? 0,
    updatedAt: c.updatedAt,
  };
}
