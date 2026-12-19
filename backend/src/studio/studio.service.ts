import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import {
  ALLOWED_MIME_TYPES,
  allowedTransitions,
  AssetStatus,
  AuditEvent,
  CASE_STATUS_LABELS,
  CASE_TRANSITIONS,
  type CaseSettingsInput,
  CaseChange,
  CaseStatus,
  DELETABLE_STATUSES,
  GameStatus,
  GameUpdateType,
  Role,
  type StudioCase,
  type StudioCaseDetail,
  type UploadTicket,
} from '@enquetes/shared';
import { AuditDetails } from '../audit/audit-log.entity.js';
import { AuditService } from '../audit/audit.service.js';
import { diffFields } from '../audit/diff.js';
import { CaseAsset } from '../cases/case-asset.entity.js';
import { CaseStep } from '../cases/case-step.entity.js';
import { CaseFile, caseStoragePrefix } from '../cases/case.entity.js';
import { countByCase } from '../cases/cases.service.js';
import { toAssetView, toStudioStep } from '../cases/serializers.js';
import { GameEventsBus } from '../games/game-events.bus.js';
import { GameSession } from '../games/game-session.entity.js';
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
    private readonly audit: AuditService,
    private readonly gameEvents: GameEventsBus,
  ) {}

  // ---------- Enquêtes ----------

  async list(): Promise<StudioCase[]> {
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

  /** Dossier complet ; avec un rôle, indique aussi les statuts accessibles. */
  async get(id: string, role?: Role): Promise<StudioCaseDetail> {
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
      ...(role && {
        allowedTransitions: allowedTransitions(caseFile.status, role),
      }),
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
    const slug = await this.uniqueSlug(dto.title);
    const caseFile = await this.dataSource.transaction(async (em) => {
      const created = await em.save(
        em.create(CaseFile, {
          title: dto.title,
          summary: dto.summary,
          difficulty: dto.difficulty,
          minPlayers: dto.minPlayers,
          maxPlayers: dto.maxPlayers,
          estimatedMinutes: dto.estimatedMinutes,
          isPremium: dto.isPremium ?? false,
          status: CaseStatus.Draft,
          slug,
        }),
      );
      await this.audit.record(
        {
          event: AuditEvent.CaseCreated,
          targetId: created.id,
          targetLabel: created.title,
          details: { slug, status: created.status },
        },
        em,
      );
      return created;
    });
    return this.get(caseFile.id);
  }

  async update(id: string, dto: UpdateCaseDto) {
    const caseFile = await this.findEditableCase(id);
    assertPlayers(
      dto.minPlayers ?? caseFile.minPlayers,
      dto.maxPlayers ?? caseFile.maxPlayers,
    );
    const changes = diffFields(caseFile, {
      title: dto.title,
      summary: dto.summary,
      difficulty: dto.difficulty,
      minPlayers: dto.minPlayers,
      maxPlayers: dto.maxPlayers,
      estimatedMinutes: dto.estimatedMinutes,
      isPremium: dto.isPremium,
    });
    if (Object.keys(changes).length > 0) {
      await this.dataSource.transaction(async (em) => {
        for (const [field, { to }] of Object.entries(changes)) {
          Object.assign(caseFile, { [field]: to });
        }
        await em.save(caseFile);
        await this.recordUpdate(em, caseFile, CaseChange.Info, { changes });
      });
    }
    return this.get(id);
  }

  /**
   * Fait avancer le dossier dans son cycle (écriture, relecture, actif,
   * inactif) selon CASE_TRANSITIONS et le rôle de l'auteur.
   */
  async changeStatus(id: string, to: CaseStatus, role: Role, comment?: string) {
    const caseFile = await this.findCase(id);
    const from = caseFile.status;
    const allowedRoles = CASE_TRANSITIONS[from][to];
    if (!allowedRoles) {
      throw new ConflictException(
        `Passage impossible de « ${CASE_STATUS_LABELS[from]} » à « ${CASE_STATUS_LABELS[to]} »`,
      );
    }
    if (!allowedRoles.includes(role)) {
      throw new ForbiddenException(
        `Votre rôle ne permet pas de passer ce dossier à « ${CASE_STATUS_LABELS[to]} »`,
      );
    }
    if (to === CaseStatus.InReview || to === CaseStatus.Active) {
      await this.assertPlayable(id);
    }

    let closedGames: string[] = [];
    await this.dataSource.transaction(async (em) => {
      const details: AuditDetails = { from, to };
      if (comment?.trim()) details.comment = comment.trim();
      if (to === CaseStatus.Draft && from === CaseStatus.Inactive) {
        // Le contenu va changer : on clôt les parties encore ouvertes.
        const open = await em.find(GameSession, {
          select: { id: true },
          where: {
            caseFileId: id,
            status: In([GameStatus.Lobby, GameStatus.InProgress]),
          },
        });
        closedGames = open.map((g) => g.id);
        if (closedGames.length) {
          await em.update(
            GameSession,
            { id: In(closedGames) },
            { status: GameStatus.Abandoned, joinCode: null },
          );
          details.gamesAbandoned = closedGames.length;
        }
      }
      caseFile.status = to;
      await em.save(caseFile);
      await this.audit.record(
        {
          event: AuditEvent.CaseStatusChanged,
          targetId: id,
          targetLabel: caseFile.title,
          details,
        },
        em,
      );
    });
    for (const gameId of closedGames) {
      this.gameEvents.publish({
        gameId,
        type: GameUpdateType.Closed,
        actor: null,
      });
    }
    return this.get(id, role);
  }

  /**
   * Réglages d'exploitation d'une enquête (admin), modifiables quel que soit
   * son statut : ils ne touchent pas au contenu relu.
   */
  async updateSettings(id: string, dto: CaseSettingsInput) {
    const caseFile = await this.findCase(id);
    const changes = diffFields(caseFile, { coopEnabled: dto.coopEnabled });
    if (Object.keys(changes).length > 0) {
      for (const [field, { to }] of Object.entries(changes)) {
        Object.assign(caseFile, { [field]: to });
      }
      await this.dataSource.transaction(async (em) => {
        await em.save(caseFile);
        await this.recordUpdate(em, caseFile, CaseChange.Settings, { changes });
      });
    }
    return this.get(id);
  }

  async remove(id: string) {
    const caseFile = await this.findCase(id);
    if (!DELETABLE_STATUSES.includes(caseFile.status)) {
      throw new ConflictException(
        `Un dossier « ${CASE_STATUS_LABELS[caseFile.status]} » ne peut pas être supprimé : il doit être en écriture ou inactif`,
      );
    }
    await this.dataSource.transaction(async (em) => {
      await em.delete(CaseFile, { id });
      await this.audit.record(
        {
          event: AuditEvent.CaseDeleted,
          targetId: id,
          targetLabel: caseFile.title,
          details: { slug: caseFile.slug, status: caseFile.status },
        },
        em,
      );
    });
    // Après validation : au pire, des fichiers orphelins, jamais l'inverse.
    await this.storage.deletePrefix(caseStoragePrefix(id));
  }

  // ---------- Étapes ----------

  async addStep(caseId: string, dto: CreateStepDto) {
    const caseFile = await this.findEditableCase(caseId);
    const step = await this.dataSource.transaction(async (em) => {
      const position = await em.countBy(CaseStep, { caseFileId: caseId });
      const saved = await em.save(
        em.create(CaseStep, {
          title: dto.title,
          question: dto.question,
          acceptedAnswers: dto.acceptedAnswers,
          briefing: dto.briefing ?? '',
          hint: dto.hint || null,
          caseFileId: caseId,
          position,
        }),
      );
      await this.recordUpdate(em, caseFile, CaseChange.StepAdded, {
        stepId: saved.id,
        position,
        title: saved.title,
      });
      return saved;
    });
    return toStudioStep(step);
  }

  async updateStep(stepId: string, dto: UpdateStepDto) {
    const step = await this.findStep(stepId);
    const caseFile = await this.findEditableCase(step.caseFileId);
    const changes = diffFields(step, {
      title: dto.title,
      briefing: dto.briefing,
      question: dto.question,
      acceptedAnswers: dto.acceptedAnswers,
      hint: dto.hint === undefined ? undefined : dto.hint || null,
    });
    if (Object.keys(changes).length > 0) {
      await this.dataSource.transaction(async (em) => {
        for (const [field, { to }] of Object.entries(changes)) {
          Object.assign(step, { [field]: to });
        }
        await em.save(step);
        await this.recordUpdate(em, caseFile, CaseChange.StepUpdated, {
          stepId,
          position: step.position,
          changes,
        });
      });
    }
    return toStudioStep(step);
  }

  async removeStep(stepId: string) {
    const step = await this.findStep(stepId);
    const caseFile = await this.findEditableCase(step.caseFileId);
    const stepAssets = await this.assets.findBy({ stepId });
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
      await this.recordUpdate(em, caseFile, CaseChange.StepRemoved, {
        stepId,
        position: step.position,
        title: step.title,
        assetsRemoved: stepAssets.map((a) => a.title),
      });
    });
    await Promise.all(stepAssets.map((a) => this.storage.delete(a.storageKey)));
  }

  async reorderSteps(caseId: string, stepIds: string[]) {
    const caseFile = await this.findEditableCase(caseId);
    const current = await this.steps.find({
      where: { caseFileId: caseId },
      order: { position: 'ASC' },
    });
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
    const before = current.map((s) => s.id);
    if (before.some((id, i) => id !== stepIds[i])) {
      await this.dataSource.transaction(async (em) => {
        for (const [position, id] of stepIds.entries()) {
          await em.update(CaseStep, { id }, { position });
        }
        await this.recordUpdate(em, caseFile, CaseChange.StepsReordered, {
          from: before,
          to: stepIds,
        });
      });
    }
    return this.get(caseId);
  }

  // ---------- Médias ----------

  /**
   * Réserve un emplacement et renvoie une URL d'envoi présignée. Le navigateur
   * envoie le fichier directement au stockage, puis appelle confirmAsset().
   * Rien n'est journalisé tant que le fichier n'est pas confirmé.
   */
  async requestUpload(
    caseId: string,
    dto: RequestUploadDto,
  ): Promise<UploadTicket> {
    await this.findEditableCase(caseId);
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
    const caseFile = await this.findEditableCase(asset.caseFileId);
    if (asset.status === AssetStatus.Ready) {
      return toAssetView(
        asset,
        await this.storage.presignDownload(asset.storageKey),
      );
    }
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
    await this.dataSource.transaction(async (em) => {
      await em.save(asset);
      await this.recordUpdate(em, caseFile, CaseChange.AssetAdded, {
        ...assetDetails(asset),
      });
    });
    return toAssetView(
      asset,
      await this.storage.presignDownload(asset.storageKey),
    );
  }

  async updateAsset(assetId: string, dto: UpdateAssetDto) {
    const asset = await this.findAsset(assetId);
    const caseFile = await this.findEditableCase(asset.caseFileId);
    if (dto.stepId) await this.findStep(dto.stepId, asset.caseFileId);
    const changes = diffFields(asset, {
      title: dto.title?.trim(),
      stepId: dto.stepId,
    });
    if (Object.keys(changes).length > 0) {
      await this.dataSource.transaction(async (em) => {
        for (const [field, { to }] of Object.entries(changes)) {
          Object.assign(asset, { [field]: to });
        }
        await em.save(asset);
        // Un envoi pas encore confirmé n'est pas du contenu : pas de trace.
        if (asset.status === AssetStatus.Ready) {
          await this.recordUpdate(em, caseFile, CaseChange.AssetUpdated, {
            assetId,
            kind: asset.kind,
            changes,
          });
        }
      });
    }
    return toAssetView(
      asset,
      asset.status === AssetStatus.Ready
        ? await this.storage.presignDownload(asset.storageKey)
        : null,
    );
  }

  async removeAsset(assetId: string) {
    const asset = await this.findAsset(assetId);
    const caseFile = await this.findEditableCase(asset.caseFileId);
    await this.dataSource.transaction(async (em) => {
      await em.delete(CaseAsset, { id: asset.id });
      if (asset.status === AssetStatus.Ready) {
        await this.recordUpdate(em, caseFile, CaseChange.AssetRemoved, {
          ...assetDetails(asset),
        });
      }
    });
    await this.storage.delete(asset.storageKey);
  }

  // ---------- Utilitaires ----------

  private async findCase(id: string) {
    const found = await this.cases.findOneBy({ id });
    if (!found) throw new NotFoundException('Enquête introuvable');
    return found;
  }

  /** Le contenu n'est modifiable qu'en écriture. */
  private async findEditableCase(id: string) {
    const caseFile = await this.findCase(id);
    if (caseFile.status !== CaseStatus.Draft) {
      throw new ConflictException(
        `Dossier « ${CASE_STATUS_LABELS[caseFile.status]} » : repassez-le en écriture pour le modifier`,
      );
    }
    return caseFile;
  }

  /** Conditions pour soumettre ou publier : au moins une étape, aucun envoi en cours. */
  private async assertPlayable(caseId: string) {
    if ((await this.steps.countBy({ caseFileId: caseId })) === 0) {
      throw new BadRequestException("Le dossier n'a encore aucune étape");
    }
    const pending = await this.assets.countBy({
      caseFileId: caseId,
      status: AssetStatus.Pending,
    });
    if (pending > 0) {
      throw new BadRequestException(
        `${pending} média(s) en cours d'envoi : terminez ou supprimez-les d'abord`,
      );
    }
  }

  /**
   * Journalise une mise à jour du contenu et rafraîchit la date de
   * modification du dossier, dans la transaction en cours.
   */
  private async recordUpdate(
    em: EntityManager,
    caseFile: CaseFile,
    action: CaseChange,
    details: AuditDetails,
  ) {
    await em.update(CaseFile, { id: caseFile.id }, { updatedAt: new Date() });
    await this.audit.record(
      {
        event: AuditEvent.CaseUpdated,
        targetId: caseFile.id,
        targetLabel: caseFile.title,
        details: { action, ...details },
      },
      em,
    );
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
): StudioCase {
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
    status: c.status,
    statusLabel: CASE_STATUS_LABELS[c.status],
    coopEnabled: c.coopEnabled,
    stepCount: c.stepCount ?? 0,
    assetCount: c.assetCount ?? 0,
    updatedAt: c.updatedAt.toISOString(),
  };
}

function assetDetails(asset: CaseAsset) {
  return {
    assetId: asset.id,
    kind: asset.kind,
    title: asset.title,
    fileName: asset.originalName,
    mimeType: asset.mimeType,
    size: asset.size,
    stepId: asset.stepId,
  };
}
