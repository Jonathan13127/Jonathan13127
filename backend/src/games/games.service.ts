import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomInt } from 'node:crypto';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service.js';
import { isAcceptedAnswer } from '../cases/answers.js';
import { CasesService } from '../cases/cases.service.js';
import { hasQuestion } from '../cases/serializers.js';
import type { AuthUser } from '../auth/current-user.decorator.js';
import { SettingsService } from '../settings/settings.service.js';
import { toPlayerSummary, User } from '../users/user.entity.js';
import { AnswerDto } from './dto/answer.dto.js';
import { CreateGameDto } from './dto/create-game.dto.js';
import { GameEventsBus } from './game-events.bus.js';
import { GameSession } from './game-session.entity.js';
import {
  type AnswerResult,
  AuditEvent,
  computeScore,
  type Dashboard,
  DIFFICULTIES,
  type Difficulty,
  type Dossier,
  GameMode,
  GameStatus,
  GameUpdateType,
  type GameUpdate,
  type GameView,
  type HintResult,
  MAX_PLAYERS,
  type PlayerScores,
  type ScoreEntry,
} from '@enquetes/shared';

// Sans caractères ambigus (0/O, 1/I).
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

@Injectable()
export class GamesService {
  constructor(
    @InjectRepository(GameSession)
    private readonly games: Repository<GameSession>,
    private readonly cases: CasesService,
    private readonly settings: SettingsService,
    private readonly events: GameEventsBus,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
  ) {}

  async create(user: AuthUser, dto: CreateGameDto) {
    const caseFile = await this.cases.findPlayable(dto.caseId, user.role);
    if (!hasQuestion(caseFile)) {
      throw new BadRequestException("Cette enquête n'a pas encore de question");
    }
    if (dto.mode === GameMode.Coop) {
      if (caseFile.maxPlayers < 2) {
        throw new BadRequestException("Cette enquête ne se joue qu'en solo");
      }
      await this.assertCoopEnabled(caseFile);
    }
    if (dto.mode === GameMode.Solo && caseFile.minPlayers > 1) {
      throw new BadRequestException('Cette enquête se joue à plusieurs');
    }
    const solo = dto.mode === GameMode.Solo;
    const me = { id: user.id } as User;
    const saved = await this.games.save(
      this.games.create({
        caseFile,
        mode: dto.mode,
        status: solo ? GameStatus.InProgress : GameStatus.Lobby,
        startedAt: solo ? new Date() : null,
        joinCode: solo ? null : await this.generateJoinCode(),
        host: me,
        players: [me],
      }),
    );
    return this.view(await this.findForPlayer(saved.id, user.id), user.id);
  }

  async findAllForUser(userId: string) {
    const games = await this.gamesOf(userId);
    return games.map((g) => this.view(g, userId));
  }

  async findOneForUser(id: string, userId: string) {
    return this.view(await this.findForPlayer(id, userId), userId);
  }

  async join(code: string, user: AuthUser) {
    const game = await this.games.findOneBy({ joinCode: code.toUpperCase() });
    if (!game) throw new NotFoundException('Aucune partie avec ce code');
    if (game.players.some((p) => p.id === user.id))
      return this.view(game, user.id);
    if (game.status !== GameStatus.Lobby) {
      throw new BadRequestException('La partie a déjà commencé');
    }
    await this.assertCoopEnabled(game.caseFile);
    if (game.players.length >= maxPlayers(game)) {
      throw new BadRequestException('La partie est complète');
    }
    game.players.push({ id: user.id } as User);
    await this.games.save(game);
    this.publish(game.id, GameUpdateType.PlayerJoined, user);
    return this.findOneForUser(game.id, user.id);
  }

  /** L'hôte lance une partie coop quand l'équipe est prête. */
  async start(id: string, user: AuthUser) {
    const game = await this.findForHost(id, user.id);
    if (game.status !== GameStatus.Lobby) {
      throw new BadRequestException('La partie a déjà commencé');
    }
    await this.assertCoopEnabled(game.caseFile);
    if (game.players.length < game.caseFile.minPlayers) {
      throw new BadRequestException(
        `Il faut au moins ${game.caseFile.minPlayers} enquêteurs pour commencer`,
      );
    }
    game.status = GameStatus.InProgress;
    game.startedAt = new Date();
    await this.games.save(game);
    this.publish(game.id, GameUpdateType.Started, user);
    return this.view(game, user.id);
  }

  async abandon(id: string, user: AuthUser) {
    const game = await this.findForHost(id, user.id);
    if (
      game.status === GameStatus.Solved ||
      game.status === GameStatus.Abandoned
    ) {
      throw new BadRequestException('La partie est déjà terminée');
    }
    game.status = GameStatus.Abandoned;
    game.completedAt = new Date();
    await this.games.save(game);
    this.publish(game.id, GameUpdateType.Abandoned, user);
    return this.view(game, user.id);
  }

  /**
   * Le dossier tel que les joueurs le voient : tout le dossier et ses médias
   * dès le lancement, la question, jamais les réponses acceptées.
   */
  async dossier(id: string, userId: string): Promise<Dossier> {
    const game = await this.findForPlayer(id, userId);
    if (game.status === GameStatus.Lobby) {
      throw new BadRequestException("La partie n'a pas encore commencé");
    }
    const c = game.caseFile;
    return {
      briefing: c.briefing,
      question: c.question,
      hasHint: !!c.hint,
      hint: game.hintUsed ? c.hint : null,
      solution:
        game.status === GameStatus.Solved
          ? (c.acceptedAnswers[0] ?? null)
          : null,
      assets: await this.cases.assetViews(game.caseFileId),
    };
  }

  /** Indice de l'enquête : compté une seule fois et partagé avec l'équipe. */
  async hint(id: string, user: AuthUser): Promise<HintResult> {
    const game = await this.findForPlayer(id, user.id);
    if (game.status === GameStatus.Lobby) {
      throw new BadRequestException("La partie n'a pas encore commencé");
    }
    const hint = game.caseFile.hint;
    if (!hint) throw new NotFoundException("Cette enquête n'a pas d'indice");
    if (game.status === GameStatus.InProgress && !game.hintUsed) {
      // Conditionnel : deux demandes simultanées ne publient qu'une fois.
      const result = await this.games.update(
        { id, hintUsed: false },
        { hintUsed: true },
      );
      if (result.affected) {
        this.publish(id, GameUpdateType.HintUsed, user, { hint });
      }
    }
    return { hint };
  }

  /** Propose une réponse à la question de l'enquête. */
  async answer(
    id: string,
    user: AuthUser,
    dto: AnswerDto,
  ): Promise<AnswerResult> {
    const userId = user.id;
    const game = await this.findForPlayer(id, userId);
    if (game.status === GameStatus.Solved) {
      throw new ConflictException(
        "L'enquête a déjà été résolue par un coéquipier",
      );
    }
    if (game.status !== GameStatus.InProgress) {
      throw new BadRequestException("La partie n'est pas en cours");
    }
    const answer = dto.answer.trim();

    if (!isAcceptedAnswer(answer, game.caseFile.acceptedAnswers)) {
      await this.games.increment({ id }, 'wrongAttempts', 1);
      this.publish(id, GameUpdateType.WrongAnswer, user, { answer });
      return { correct: false, game: await this.findOneForUser(id, userId) };
    }

    const completedAt = new Date();
    const solved = await this.dataSource.transaction(async (em) => {
      // Mise à jour conditionnelle : un seul joueur résout l'enquête en cas de réponses simultanées.
      const result = await em
        .createQueryBuilder()
        .update(GameSession)
        .set({ status: GameStatus.Solved, completedAt, solvedById: userId })
        .where('id = :id AND status = :status', {
          id,
          status: GameStatus.InProgress,
        })
        .execute();
      if (!result.affected) return false;

      // Points de chaque joueur, figés sur la partie et tracés dans l'audit.
      const c = game.caseFile;
      const elapsedMs =
        completedAt.getTime() - (game.startedAt ?? completedAt).getTime();
      const points: Record<string, number> = {};
      for (const player of game.players) {
        const answerer = player.id === userId;
        const score = computeScore({
          difficulty: c.difficulty,
          estimatedMinutes: c.estimatedMinutes,
          elapsedMinutes: elapsedMs / 60_000,
          mode: game.mode,
          answerer,
        });
        points[player.id] = score.points;
        await this.audit.record(
          {
            event: AuditEvent.PointsAwarded,
            targetId: player.id,
            targetLabel: player.displayName,
            details: {
              gameId: id,
              caseId: c.id,
              caseTitle: c.title,
              mode: game.mode,
              difficulty: c.difficulty,
              estimatedMinutes: c.estimatedMinutes,
              elapsedMinutes: Math.round(elapsedMs / 6_000) / 10,
              answerer,
              ...score,
            },
          },
          em,
        );
      }
      await em.update(GameSession, { id }, { points });
      return true;
    });
    if (!solved) {
      throw new ConflictException(
        "L'enquête a déjà été résolue par un coéquipier",
      );
    }
    this.publish(id, GameUpdateType.Solved, user, { answer });
    return { correct: true, game: await this.findOneForUser(id, userId) };
  }

  /** Tableau de bord : statistiques et parties de l'utilisateur. */
  async dashboard(userId: string): Promise<Dashboard> {
    const games = await this.gamesOf(userId);
    const solved = games.filter((g) => g.status === GameStatus.Solved);
    const durations = solved
      .filter((g) => g.startedAt && g.completedAt)
      .map((g) => (g.completedAt!.getTime() - g.startedAt!.getTime()) / 60_000);
    const solvedCases = new Map(solved.map((g) => [g.caseFileId, g.caseFile]));
    const solvedByDifficulty = Object.fromEntries(
      DIFFICULTIES.map((d) => [d, 0]),
    ) as Record<Difficulty, number>;
    for (const c of solvedCases.values()) solvedByDifficulty[c.difficulty]++;

    const active = games.filter(
      (g) =>
        g.status === GameStatus.Lobby || g.status === GameStatus.InProgress,
    );
    const finished = games.filter((g) => !active.includes(g)).slice(0, 10);

    return {
      scores: await this.scores(userId),
      stats: {
        gamesPlayed: games.filter((g) => g.status !== GameStatus.Lobby).length,
        gamesSolved: solved.length,
        gamesInProgress: active.length,
        gamesAbandoned: games.filter((g) => g.status === GameStatus.Abandoned)
          .length,
        coopGames: games.filter((g) => g.mode === GameMode.Coop).length,
        solvedByMe: solved.filter((g) => g.solvedById === userId).length,
        casesSolved: solvedCases.size,
        averageSolveMinutes: durations.length
          ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
          : null,
        solvedByDifficulty,
      },
      active: active.map((g) => this.view(g, userId)),
      history: finished.map((g) => this.view(g, userId)),
    };
  }

  /**
   * Scores solo et coop du joueur, recalculés depuis le journal d'audit
   * (source unique de l'historique des points).
   */
  async scores(userId: string): Promise<PlayerScores> {
    const logs = await this.audit.listFor(AuditEvent.PointsAwarded, userId);
    const history = logs.map((log): ScoreEntry => {
      const d = log.details ?? {};
      return {
        at: log.occurredAt.toISOString(),
        gameId: String(d.gameId),
        caseId: String(d.caseId),
        caseTitle: String(d.caseTitle),
        mode: d.mode as GameMode,
        difficulty: d.difficulty as Difficulty,
        points: Number(d.points),
        answerer: d.answerer === true,
        elapsedMinutes: Number(d.elapsedMinutes),
        estimatedMinutes: Number(d.estimatedMinutes),
      };
    });
    const sum = (mode: GameMode) =>
      history.filter((h) => h.mode === mode).reduce((t, h) => t + h.points, 0);
    const solo = sum(GameMode.Solo);
    const coop = sum(GameMode.Coop);
    return { solo, coop, total: solo + coop, history };
  }

  // ---------- Utilitaires ----------

  /** Coop : interrupteur global d'abord, puis celui de l'enquête. */
  private async assertCoopEnabled(caseFile: { coopEnabled: boolean }) {
    const settings = await this.settings.get();
    if (!settings.coopEnabled) {
      throw new ForbiddenException('Le mode coop est désactivé');
    }
    if (!caseFile.coopEnabled) {
      throw new ForbiddenException(
        'Le mode coop est désactivé pour cette enquête',
      );
    }
  }

  private publish(
    gameId: string,
    type: GameUpdateType,
    user: AuthUser,
    extra: Partial<GameUpdate> = {},
  ) {
    this.events.publish({
      ...extra,
      gameId,
      type,
      actor: { id: user.id, displayName: user.displayName },
    });
  }

  private gamesOf(userId: string): Promise<GameSession[]> {
    return this.games
      .createQueryBuilder('game')
      .innerJoin('game.players', 'me', 'me.id = :userId', { userId })
      .leftJoinAndSelect('game.caseFile', 'caseFile')
      .leftJoinAndSelect('game.host', 'host')
      .leftJoinAndSelect('game.players', 'players')
      .leftJoinAndSelect('game.solvedBy', 'solvedBy')
      .orderBy('game.updatedAt', 'DESC')
      .getMany();
  }

  private async findForPlayer(id: string, userId: string) {
    const game = await this.games.findOneBy({ id });
    if (!game) throw new NotFoundException('Partie introuvable');
    if (!game.players.some((p) => p.id === userId)) {
      throw new ForbiddenException('Vous ne participez pas à cette partie');
    }
    return game;
  }

  private async findForHost(id: string, userId: string) {
    const game = await this.findForPlayer(id, userId);
    if (game.hostId !== userId) {
      throw new ForbiddenException("Seul l'hôte peut faire cela");
    }
    return game;
  }

  private view(game: GameSession, userId: string): GameView {
    const c = game.caseFile;
    return {
      id: game.id,
      mode: game.mode,
      status: game.status,
      joinCode: game.joinCode,
      isHost: game.hostId === userId,
      maxPlayers: maxPlayers(game),
      createdAt: game.createdAt.toISOString(),
      updatedAt: game.updatedAt.toISOString(),
      startedAt: game.startedAt?.toISOString() ?? null,
      completedAt: game.completedAt?.toISOString() ?? null,
      hintUsed: game.hintUsed,
      wrongAttempts: game.wrongAttempts,
      solvedBy: game.solvedBy ? toPlayerSummary(game.solvedBy) : null,
      myPoints: game.points?.[userId] ?? null,
      caseFile: {
        id: c.id,
        title: c.title,
        difficulty: c.difficulty,
        isPremium: c.isPremium,
        minPlayers: c.minPlayers,
        estimatedMinutes: c.estimatedMinutes,
      },
      host: toPlayerSummary(game.host),
      players: game.players.map(toPlayerSummary),
    };
  }

  private async generateJoinCode(): Promise<string> {
    for (;;) {
      const code = Array.from(
        { length: 6 },
        () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)],
      ).join('');
      if (!(await this.games.existsBy({ joinCode: code }))) return code;
    }
  }
}

function maxPlayers(game: GameSession): number {
  return game.mode === GameMode.Solo
    ? 1
    : Math.min(game.caseFile.maxPlayers, MAX_PLAYERS);
}
