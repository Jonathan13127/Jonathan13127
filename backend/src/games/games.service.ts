import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomInt } from 'node:crypto';
import { Repository } from 'typeorm';
import { isAcceptedAnswer } from '../cases/answers.js';
import { CasesService } from '../cases/cases.service.js';
import { toPlayerStep } from '../cases/serializers.js';
import type { AuthUser } from '../auth/current-user.decorator.js';
import { SettingsService } from '../settings/settings.service.js';
import { toPlayerSummary, User } from '../users/user.entity.js';
import { AnswerDto } from './dto/answer.dto.js';
import { CreateGameDto } from './dto/create-game.dto.js';
import { GameEventsBus } from './game-events.bus.js';
import { GameSession } from './game-session.entity.js';
import { GameStepProgress } from './game-step-progress.entity.js';
import {
  type AnswerResult,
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
} from '@enquetes/shared';

// Sans caractères ambigus (0/O, 1/I).
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

@Injectable()
export class GamesService {
  constructor(
    @InjectRepository(GameSession)
    private readonly games: Repository<GameSession>,
    @InjectRepository(GameStepProgress)
    private readonly progress: Repository<GameStepProgress>,
    private readonly cases: CasesService,
    private readonly settings: SettingsService,
    private readonly events: GameEventsBus,
  ) {}

  async create(user: AuthUser, dto: CreateGameDto) {
    const caseFile = await this.cases.findPlayable(dto.caseId, user.role);
    if ((await this.cases.countSteps(caseFile.id)) === 0) {
      throw new BadRequestException("Cette enquête n'a pas encore d'étape");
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
    return Promise.all(games.map((g) => this.view(g, userId)));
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
   * Le dossier tel que les joueurs le voient : étapes débloquées (sans les
   * réponses), médias communs et médias des étapes débloquées.
   */
  async dossier(id: string, userId: string): Promise<Dossier> {
    const game = await this.findForPlayer(id, userId);
    if (game.status === GameStatus.Lobby) {
      throw new BadRequestException("La partie n'a pas encore commencé");
    }
    const steps = await this.cases.stepsOf(game.caseFileId);
    const unlocked =
      game.status === GameStatus.Solved
        ? steps
        : steps.slice(0, game.currentStep + 1);
    const done = await this.progress.find({
      where: { gameId: id },
      order: { position: 'ASC' },
    });
    const doneByPosition = new Map(done.map((p) => [p.position, p]));

    return {
      steps: unlocked.map((s) => {
        const p = doneByPosition.get(s.position);
        return {
          ...toPlayerStep(s),
          solved: !!p,
          solvedBy: p?.completedBy ? toPlayerSummary(p.completedBy) : null,
          solvedAt: p?.completedAt.toISOString() ?? null,
        };
      }),
      assets: await this.cases.assetViews(
        game.caseFileId,
        unlocked.map((s) => s.id),
      ),
    };
  }

  async hint(
    id: string,
    user: AuthUser,
    position: number,
  ): Promise<HintResult> {
    const game = await this.findForPlayer(id, user.id);
    const step = (await this.cases.stepsOf(game.caseFileId))[position];
    if (
      !step ||
      position > game.currentStep ||
      game.status === GameStatus.Lobby
    ) {
      throw new NotFoundException('Étape non débloquée');
    }
    if (
      position === game.currentStep &&
      game.status === GameStatus.InProgress
    ) {
      await this.games.increment({ id }, 'hintsUsed', 1);
      // L'équipe reçoit l'indice : personne n'a à le redemander (et à le recompter).
      this.publish(id, GameUpdateType.HintUsed, user, {
        position,
        hint: step.hint,
      });
    }
    return { hint: step.hint };
  }

  /** Propose une réponse pour l'étape en cours. */
  async answer(
    id: string,
    user: AuthUser,
    dto: AnswerDto,
  ): Promise<AnswerResult> {
    const userId = user.id;
    const game = await this.findForPlayer(id, userId);
    if (game.status !== GameStatus.InProgress) {
      throw new BadRequestException("La partie n'est pas en cours");
    }
    if (dto.position !== game.currentStep) {
      throw new ConflictException(
        'Cette étape a déjà été résolue par un coéquipier',
      );
    }
    const steps = await this.cases.stepsOf(game.caseFileId);
    const step = steps[game.currentStep];
    if (!step) throw new ConflictException('Étape introuvable');

    if (!isAcceptedAnswer(dto.answer, step.acceptedAnswers)) {
      await this.games.increment({ id }, 'currentStepAttempts', 1);
      this.publish(id, GameUpdateType.WrongAnswer, user, {
        position: step.position,
        answer: dto.answer.trim(),
      });
      return { correct: false, game: await this.findOneForUser(id, userId) };
    }

    const next = game.currentStep + 1;
    const finished = next >= steps.length;
    // Mise à jour conditionnelle : un seul joueur valide l'étape en cas de réponses simultanées.
    const result = await this.games
      .createQueryBuilder()
      .update(GameSession)
      .set({
        currentStep: next,
        currentStepAttempts: 0,
        ...(finished
          ? { status: GameStatus.Solved, completedAt: new Date() }
          : {}),
      })
      .where('id = :id AND currentStep = :current', {
        id,
        current: game.currentStep,
      })
      .execute();
    if (!result.affected) {
      throw new ConflictException(
        'Cette étape a déjà été résolue par un coéquipier',
      );
    }
    await this.progress.save(
      this.progress.create({
        gameId: id,
        position: step.position,
        stepTitle: step.title,
        wrongAttempts: game.currentStepAttempts,
        completedById: userId,
      }),
    );
    this.publish(id, GameUpdateType.StepSolved, user, {
      position: step.position,
      finished,
    });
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
      stats: {
        gamesPlayed: games.filter((g) => g.status !== GameStatus.Lobby).length,
        gamesSolved: solved.length,
        gamesInProgress: active.length,
        gamesAbandoned: games.filter((g) => g.status === GameStatus.Abandoned)
          .length,
        coopGames: games.filter((g) => g.mode === GameMode.Coop).length,
        stepsSolvedByMe: await this.progress.countBy({ completedById: userId }),
        casesSolved: solvedCases.size,
        averageSolveMinutes: durations.length
          ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
          : null,
        solvedByDifficulty,
      },
      active: await Promise.all(active.map((g) => this.view(g, userId))),
      history: await Promise.all(finished.map((g) => this.view(g, userId))),
    };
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

  private async view(game: GameSession, userId: string): Promise<GameView> {
    const total = await this.cases.countSteps(game.caseFileId);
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
      hintsUsed: game.hintsUsed,
      progress: {
        current: Math.min(game.currentStep, total),
        total,
        percent: total
          ? Math.round((Math.min(game.currentStep, total) / total) * 100)
          : 0,
      },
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
