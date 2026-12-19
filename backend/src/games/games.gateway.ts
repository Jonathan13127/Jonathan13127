import { Logger, OnModuleDestroy } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import { isUUID } from 'class-validator';
import type { Namespace, Socket } from 'socket.io';
import type { Subscription } from 'rxjs';
import { Repository } from 'typeorm';
import {
  GAMES_NAMESPACE,
  type GamePresence,
  GameSocketEvent,
  type SubscribeAck,
} from '@enquetes/shared';
import type { AuthUser, JwtPayload } from '../auth/current-user.decorator.js';
import { UsersService } from '../users/users.service.js';
import { GameEventsBus } from './game-events.bus.js';
import { GameSession } from './game-session.entity.js';

interface SocketData {
  user: AuthUser;
  games: Set<string>;
}
type GameSocket = Socket<
  Record<string, never>,
  Record<string, never>,
  Record<string, never>,
  SocketData
>;

const room = (gameId: string) => `game:${gameId}`;

/**
 * Temps réel des parties (Socket.IO, namespace /games).
 *
 * 1. Le client se connecte avec son JWT : `io('/games', { auth: { token } })`.
 * 2. Il suit une partie : `emit('game:subscribe', { gameId }, ack)`, accepté
 *    seulement s'il en est joueur.
 * 3. Il reçoit `game:update` à chaque action d'un coéquipier, et
 *    `game:presence` quand un joueur se connecte ou part.
 *
 * Les actions passent toujours par l'API HTTP : le socket ne fait que
 * prévenir. Une instance seule : à plusieurs, ajouter l'adaptateur Redis.
 */
@WebSocketGateway({
  namespace: GAMES_NAMESPACE,
  cors: {
    // Évalué à chaque connexion, une fois .env chargé par ConfigModule.
    origin: (
      origin: string | undefined,
      cb: (err: Error | null, allow?: boolean) => void,
    ) =>
      cb(
        null,
        !origin ||
          origin === (process.env.FRONTEND_URL ?? 'http://localhost:4200'),
      ),
    credentials: true,
  },
})
export class GamesGateway
  implements OnGatewayInit, OnGatewayDisconnect, OnModuleDestroy
{
  private readonly logger = new Logger(GamesGateway.name);
  private namespace?: Namespace;
  private subscription?: Subscription;

  constructor(
    private readonly jwt: JwtService,
    private readonly users: UsersService,
    private readonly bus: GameEventsBus,
    @InjectRepository(GameSession)
    private readonly games: Repository<GameSession>,
  ) {}

  afterInit(namespace: Namespace) {
    this.namespace = namespace;
    // Authentification à la connexion : refus = `connect_error` côté client.
    namespace.use((socket, next) => {
      this.authenticate(socket as GameSocket)
        .then(() => next())
        .catch(() => next(new Error('Non authentifié')));
    });
    this.subscription = this.bus.updates$.subscribe((update) => {
      namespace.to(room(update.gameId)).emit(GameSocketEvent.Update, update);
    });
  }

  onModuleDestroy() {
    this.subscription?.unsubscribe();
  }

  @SubscribeMessage(GameSocketEvent.Subscribe)
  async subscribe(
    @ConnectedSocket() socket: GameSocket,
    @MessageBody() body: unknown,
  ): Promise<SubscribeAck> {
    const gameId = gameIdOf(body);
    if (!gameId) return { ok: false, error: 'Partie invalide' };
    const isPlayer = await this.games
      .createQueryBuilder('game')
      .innerJoin('game.players', 'player', 'player.id = :userId', {
        userId: socket.data.user.id,
      })
      .where('game.id = :gameId', { gameId })
      .getExists();
    if (!isPlayer) {
      return { ok: false, error: 'Vous ne participez pas à cette partie' };
    }
    await socket.join(room(gameId));
    socket.data.games.add(gameId);
    await this.broadcastPresence(gameId);
    return { ok: true };
  }

  @SubscribeMessage(GameSocketEvent.Unsubscribe)
  async unsubscribe(
    @ConnectedSocket() socket: GameSocket,
    @MessageBody() body: unknown,
  ): Promise<SubscribeAck> {
    const gameId = gameIdOf(body);
    if (gameId && socket.data.games.delete(gameId)) {
      await socket.leave(room(gameId));
      await this.broadcastPresence(gameId);
    }
    return { ok: true };
  }

  async handleDisconnect(socket: GameSocket) {
    for (const gameId of socket.data.games ?? []) {
      await this.broadcastPresence(gameId);
    }
  }

  private async authenticate(socket: GameSocket) {
    const token: unknown = socket.handshake.auth?.token;
    if (typeof token !== 'string') throw new Error('Jeton absent');
    const payload = await this.jwt.verifyAsync<JwtPayload>(token);
    const user = await this.users.findById(payload.sub);
    if (!user) throw new Error('Compte introuvable');
    socket.data.user = {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
    };
    socket.data.games = new Set();
  }

  private async broadcastPresence(gameId: string) {
    if (!this.namespace) return;
    try {
      const sockets = await this.namespace.in(room(gameId)).fetchSockets();
      const presence: GamePresence = {
        gameId,
        online: [
          ...new Set(sockets.map((s) => (s.data as SocketData).user.id)),
        ],
      };
      this.namespace.to(room(gameId)).emit(GameSocketEvent.Presence, presence);
    } catch (err) {
      this.logger.warn(`Présence ${gameId} : ${String(err)}`);
    }
  }
}

function gameIdOf(body: unknown): string | null {
  const gameId = (body as { gameId?: unknown } | null)?.gameId;
  return typeof gameId === 'string' && isUUID(gameId) ? gameId : null;
}
