import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { AnswerDto } from './dto/answer.dto.js';
import { CreateGameDto } from './dto/create-game.dto.js';
import { JoinGameDto } from './dto/join-game.dto.js';
import { GamesService } from './games.service.js';

@Controller()
export class GamesController {
  constructor(private readonly games: GamesService) {}

  @Get('me/dashboard')
  dashboard(@CurrentUser() user: AuthUser) {
    return this.games.dashboard(user.id);
  }

  /** Scores solo et coop, avec tout l'historique des points. */
  @Get('me/scores')
  scores(@CurrentUser() user: AuthUser) {
    return this.games.scores(user.id);
  }

  @Post('games')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateGameDto) {
    return this.games.create(user, dto);
  }

  @Get('games')
  findMine(@CurrentUser() user: AuthUser) {
    return this.games.findAllForUser(user.id);
  }

  @Post('games/join')
  @HttpCode(200)
  join(@CurrentUser() user: AuthUser, @Body() dto: JoinGameDto) {
    return this.games.join(dto.code, user);
  }

  @Get('games/:id')
  findOne(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.games.findOneForUser(id, user.id);
  }

  @Post('games/:id/start')
  @HttpCode(200)
  start(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.games.start(id, user);
  }

  @Post('games/:id/abandon')
  @HttpCode(200)
  abandon(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.games.abandon(id, user);
  }

  @Get('games/:id/dossier')
  dossier(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.games.dossier(id, user.id);
  }

  @Get('games/:id/hint')
  hint(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.games.hint(id, user);
  }

  @Post('games/:id/answer')
  @HttpCode(200)
  answer(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AnswerDto,
  ) {
    return this.games.answer(id, user, dto);
  }
}
