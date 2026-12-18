import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomInt } from 'node:crypto';
import { Repository } from 'typeorm';
import { CasesService } from '../cases/cases.service.js';
import { toPublicUser, User } from '../users/user.entity.js';
import { CreateGameDto } from './dto/create-game.dto.js';
import { GameMode, GameSession, GameStatus } from './game-session.entity.js';

// Sans caractères ambigus (0/O, 1/I).
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

@Injectable()
export class GamesService {
  constructor(
    @InjectRepository(GameSession)
    private readonly games: Repository<GameSession>,
    private readonly cases: CasesService,
  ) {}

  async create(userId: string, dto: CreateGameDto) {
    const caseFile = await this.cases.findOne(dto.caseId);
    if (dto.mode === GameMode.Coop && caseFile.maxPlayers < 2) {
      throw new BadRequestException("Cette enquête ne se joue qu'en solo");
    }
    if (dto.mode === GameMode.Solo && caseFile.minPlayers > 1) {
      throw new BadRequestException('Cette enquête se joue à plusieurs');
    }
    const player = { id: userId } as User;
    const game = this.games.create({
      caseFile,
      mode: dto.mode,
      status:
        dto.mode === GameMode.Solo ? GameStatus.InProgress : GameStatus.Lobby,
      joinCode:
        dto.mode === GameMode.Coop ? await this.generateJoinCode() : null,
      host: player,
      players: [player],
    });
    const saved = await this.games.save(game);
    return this.findOneForUser(saved.id, userId);
  }

  async findAllForUser(userId: string) {
    const games = await this.games
      .createQueryBuilder('game')
      .innerJoin('game.players', 'me', 'me.id = :userId', { userId })
      .leftJoinAndSelect('game.caseFile', 'caseFile')
      .leftJoinAndSelect('game.host', 'host')
      .leftJoinAndSelect('game.players', 'players')
      .orderBy('game.createdAt', 'DESC')
      .getMany();
    return games.map(serialize);
  }

  async findOneForUser(id: string, userId: string) {
    const game = await this.games.findOneBy({ id });
    if (!game) throw new NotFoundException('Partie introuvable');
    if (!game.players.some((p) => p.id === userId)) {
      throw new ForbiddenException('Vous ne participez pas à cette partie');
    }
    return serialize(game);
  }

  async join(code: string, userId: string) {
    const game = await this.games.findOneBy({ joinCode: code.toUpperCase() });
    if (!game) throw new NotFoundException('Aucune partie avec ce code');
    if (game.players.some((p) => p.id === userId)) return serialize(game);
    if (game.status !== GameStatus.Lobby) {
      throw new BadRequestException('La partie a déjà commencé');
    }
    if (game.players.length >= game.caseFile.maxPlayers) {
      throw new BadRequestException('La partie est complète');
    }
    game.players.push({ id: userId } as User);
    await this.games.save(game);
    return this.findOneForUser(game.id, userId);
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

function serialize(game: GameSession) {
  return {
    id: game.id,
    mode: game.mode,
    status: game.status,
    joinCode: game.joinCode,
    createdAt: game.createdAt,
    caseFile: game.caseFile,
    host: toPublicUser(game.host),
    players: game.players.map(toPublicUser),
  };
}
