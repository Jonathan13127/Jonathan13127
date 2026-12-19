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
  canEditContent,
  DELETABLE_STATUSES,
  GameStatus,
  GameUpdateType,
  type Role,
  roleOnCase,
  type StudioCase,
  type StudioCaseDetail,
  type UploadTicket,
} from '@enquetes/shared';
import type { AuthUser } from '../auth/current-user.decorator.js';
import { AuditDetails } from '../audit/audit-log.entity.js';
import { AuditService } from '../audit/audit.service.js';
import { diffFields } from '../audit/diff.js';
import { CaseAsset } from '../cases/case-asset.entity.js';
import { CaseFile, caseStoragePrefix } from '../cases/case.entity.js';
import { countByCase } from '../cases/cases.service.js';
import { hasQuestion, toAssetView } from '../cases/serializers.js';
import { GameEventsBus } from '../games/game-events.bus.js';
import { GameSession } from '../games/game-session.entity.js';
import { StorageService } from '../storage/storage.service.js';
import { toPlayerSummary, User } from '../users/user.entity.js';
import { normalizeEmail } from '../users/users.service.js';
import { CreateCaseDto, UpdateCaseDto } from './dto/case.dto.js';
import { RequestUploadDto, UpdateAssetDto } from './dto/asset.dto.js';

/** Utilisateur qui agit : ses droits sur un dossier dépendent de son rôle et de ses dossiers. */
export type Actor = Pick<AuthUser, 'id' | 'role'>;

@Injectable()
export class StudioService {
  constructor(
    @InjectRepository(CaseFile) private readonly cases: Repository<CaseFile>,
    @InjectRepository(CaseAsset) private readonly assets: Repository<CaseAsset>,
    private readonly storage: StorageService,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    private readonly gameEvents: GameEventsBus,
  ) {}

  // ---------- Enquêtes ----------

  /** Dossiers visibles par l'utilisateur : un scénariste ne voit que les siens. */
  async list(actor: Actor): Promise<StudioCase[]> {
    const list = (
      await this.cases.find({
        relations: { authors: true },
        order: { updatedAt: 'DESC' },
      })
    ).filter((c) => roleOn(c, actor) !== null);
    const assets = await countByCase(
      this.assets,
      list.map((c) => c.id),
    );
    return list.map((c) =>
      toStudioCaseSummary(
        Object.assign(c, { assetCount: assets.get(c.id) ?? 0 }),
      ),
    );
  }

  /** Dossier complet ; pour un utilisateur, indique aussi ce qu'il peut y faire. */
  async get(id: string, actor?: Actor): Promise<StudioCaseDetail> {
    const caseFile = await this.findCase(id);
    const role = actor ? this.assertCanRead(caseFile, actor) : null;
    const assets = await this.assets.find({
      where: { caseFileId: id },
      order: { createdAt: 'ASC' },
    });
    return {
      ...toStudioCaseSummary(
        Object.assign(caseFile, { assetCount: assets.length }),
      ),
      ...(actor && {
        allowedTransitions: allowedTransitions(caseFile.status, role),
        canEdit: canEditContent(role!),
      }),
      briefing: caseFile.briefing,
      question: caseFile.question,
      acceptedAnswers: caseFile.acceptedAnswers,
      hint: caseFile.hint,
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

  /** Le créateur devient le premier auteur du dossier. */
  async create(dto: CreateCaseDto, actor: Actor) {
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
          briefing: dto.briefing ?? '',
          question: dto.question ?? '',
          acceptedAnswers: cleanAnswers(dto.acceptedAnswers),
          hint: dto.hint?.trim() || null,
          status: CaseStatus.Draft,
          slug,
          authors: [{ id: actor.id } as User],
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
    return this.get(caseFile.id, actor);
  }

  async update(id: string, dto: UpdateCaseDto, actor: Actor) {
    const caseFile = await this.findEditableCase(id, actor);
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
      briefing: dto.briefing,
      question: dto.question,
      acceptedAnswers:
        dto.acceptedAnswers === undefined
          ? undefined
          : cleanAnswers(dto.acceptedAnswers),
      hint: dto.hint === undefined ? undefined : dto.hint?.trim() || null,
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
    return this.get(id, actor);
  }

  /**
   * Fait avancer le dossier dans son cycle (écriture, relecture, actif,
   * inactif) selon CASE_TRANSITIONS et le rôle de l'auteur.
   */
  async changeStatus(
    id: string,
    to: CaseStatus,
    actor: Actor,
    comment?: string,
  ) {
    const caseFile = await this.findCase(id);
    const role = this.assertCanRead(caseFile, actor);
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
      await this.assertPlayable(caseFile);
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
    return this.get(id, actor);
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

  async remove(id: string, actor: Actor) {
    const caseFile = await this.findCase(id);
    this.assertCanEdit(caseFile, actor);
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

  // ---------- Auteurs ----------

  /**
   * Ajoute un co-auteur, désigné par l'e-mail de son compte. Possible quel
   * que soit le statut : la liste des auteurs n'est pas du contenu relu.
   */
  async addAuthor(id: string, email: string, actor: Actor) {
    const caseFile = await this.findCase(id);
    this.assertCanEdit(caseFile, actor);
    const user = await this.dataSource
      .getRepository(User)
      .findOneBy({ email: normalizeEmail(email) });
    if (!user) throw new NotFoundException('Aucun compte avec cet e-mail');
    if (!canEditContent(user.role)) {
      throw new BadRequestException(
        'Seuls les scénaristes, les éditeurs et les admins peuvent être auteurs',
      );
    }
    if (!caseFile.authors.some((a) => a.id === user.id)) {
      await this.dataSource.transaction(async (em) => {
        await em
          .createQueryBuilder()
          .relation(CaseFile, 'authors')
          .of(id)
          .add(user.id);
        await this.recordUpdate(em, caseFile, CaseChange.Authors, {
          added: toPlayerSummary(user),
        });
      });
    }
    return this.get(id, actor);
  }

  /** Retire un auteur ; le dossier en garde toujours au moins un. */
  async removeAuthor(id: string, userId: string, actor: Actor) {
    const caseFile = await this.findCase(id);
    this.assertCanEdit(caseFile, actor);
    const author = caseFile.authors.find((a) => a.id === userId);
    if (!author) throw new NotFoundException("Ce compte n'est pas auteur");
    if (caseFile.authors.length === 1) {
      throw new ConflictException('Le dossier doit garder au moins un auteur');
    }
    await this.dataSource.transaction(async (em) => {
      await em
        .createQueryBuilder()
        .relation(CaseFile, 'authors')
        .of(id)
        .remove(userId);
      await this.recordUpdate(em, caseFile, CaseChange.Authors, {
        removed: toPlayerSummary(author),
      });
    });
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
    actor: Actor,
  ): Promise<UploadTicket> {
    await this.findEditableCase(caseId, actor);
    const type = ALLOWED_MIME_TYPES[dto.mimeType];
    if (dto.size > type.maxSize) {
      throw new BadRequestException(
        `Fichier trop volumineux (max ${Math.round(type.maxSize / 1024 / 1024)} Mo)`,
      );
    }
    const id = randomUUID();
    const asset = await this.assets.save(
      this.assets.create({
        id,
        caseFileId: caseId,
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
  async confirmAsset(assetId: string, actor: Actor) {
    const asset = await this.findAsset(assetId);
    const caseFile = await this.findEditableCase(asset.caseFileId, actor);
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

  async updateAsset(assetId: string, dto: UpdateAssetDto, actor: Actor) {
    const asset = await this.findAsset(assetId);
    const caseFile = await this.findEditableCase(asset.caseFileId, actor);
    const changes = diffFields(asset, { title: dto.title?.trim() });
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

  async removeAsset(assetId: string, actor: Actor) {
    const asset = await this.findAsset(assetId);
    const caseFile = await this.findEditableCase(asset.caseFileId, actor);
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
    const found = await this.cases.findOne({
      where: { id },
      relations: { authors: true },
    });
    if (!found) throw new NotFoundException('Enquête introuvable');
    return found;
  }

  /** Rôle de l'utilisateur sur ce dossier ; refus s'il ne doit pas le voir. */
  private assertCanRead(caseFile: CaseFile, actor: Actor): Role {
    const role = roleOn(caseFile, actor);
    if (!role) {
      throw new ForbiddenException("Vous n'êtes pas auteur de ce dossier");
    }
    return role;
  }

  /** Seuls les auteurs du dossier et les admins le modifient. */
  private assertCanEdit(caseFile: CaseFile, actor: Actor) {
    if (!canEditContent(this.assertCanRead(caseFile, actor))) {
      throw new ForbiddenException(
        'Seuls les auteurs du dossier peuvent le modifier',
      );
    }
  }

  /** Le contenu n'est modifiable qu'en écriture, et par ses auteurs. */
  private async findEditableCase(id: string, actor: Actor) {
    const caseFile = await this.findCase(id);
    this.assertCanEdit(caseFile, actor);
    if (caseFile.status !== CaseStatus.Draft) {
      throw new ConflictException(
        `Dossier « ${CASE_STATUS_LABELS[caseFile.status]} » : repassez-le en écriture pour le modifier`,
      );
    }
    return caseFile;
  }

  /** Conditions pour soumettre ou publier : une question avec réponse, aucun envoi en cours. */
  private async assertPlayable(caseFile: CaseFile) {
    if (!hasQuestion(caseFile)) {
      throw new BadRequestException(
        'Le dossier doit avoir une question et au moins une réponse acceptée',
      );
    }
    const caseId = caseFile.id;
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

/** Réponses sans espaces superflus, vides et doublons retirés. */
function cleanAnswers(answers: string[] | undefined): string[] {
  return [...new Set((answers ?? []).map((a) => a.trim()).filter(Boolean))];
}

function toStudioCaseSummary(
  c: CaseFile & { assetCount?: number },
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
    hasQuestion: hasQuestion(c),
    assetCount: c.assetCount ?? 0,
    authors: (c.authors ?? []).map(toPlayerSummary),
    updatedAt: c.updatedAt.toISOString(),
  };
}

/** Rôle de l'utilisateur sur ce dossier (voir roleOnCase). */
function roleOn(caseFile: CaseFile, actor: Actor): Role | null {
  return roleOnCase(
    actor.role,
    caseFile.authors.some((a) => a.id === actor.id),
  );
}

/** Identifiants des dossiers dont l'utilisateur est auteur. */
export async function authoredCaseIds(
  dataSource: DataSource,
  userId: string,
): Promise<string[]> {
  const rows = await dataSource.getRepository(CaseFile).find({
    select: { id: true },
    where: { authors: { id: userId } },
  });
  return rows.map((r) => r.id);
}

function assetDetails(asset: CaseAsset) {
  return {
    assetId: asset.id,
    kind: asset.kind,
    title: asset.title,
    fileName: asset.originalName,
    mimeType: asset.mimeType,
    size: asset.size,
  };
}
