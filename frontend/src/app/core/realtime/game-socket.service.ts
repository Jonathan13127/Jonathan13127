import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { io } from 'socket.io-client';
import {
  GAMES_NAMESPACE,
  GamePresence,
  GameSocketEvent,
  GameUpdate,
  SubscribeAck,
} from '@enquetes/shared';
import { AuthService } from '../auth/auth.service';

export type GameSocketMessage =
  | { kind: 'connected' }
  | { kind: 'disconnected' }
  | { kind: 'error'; message: string }
  | { kind: 'update'; update: GameUpdate }
  | { kind: 'presence'; presence: GamePresence };

/**
 * Suit une partie en temps réel (Socket.IO, namespace /games). La connexion
 * s'ouvre à l'abonnement et se ferme à la désinscription. À chaque
 * (re)connexion, la partie est re-suivie et `connected` est émis : l'appelant
 * recharge alors l'état pour rattraper ce qu'il a manqué.
 */
@Injectable({ providedIn: 'root' })
export class GameSocketService {
  private readonly auth = inject(AuthService);

  watch(gameId: string): Observable<GameSocketMessage> {
    return new Observable<GameSocketMessage>((subscriber) => {
      const socket = io(GAMES_NAMESPACE, {
        // Relu à chaque reconnexion : suit une reconnexion de l'utilisateur.
        auth: (cb) => cb({ token: this.auth.token }),
      });

      socket.on('connect', () => {
        socket.emit(GameSocketEvent.Subscribe, { gameId }, (ack: SubscribeAck) => {
          subscriber.next(ack.ok ? { kind: 'connected' } : { kind: 'error', message: ack.error });
        });
      });
      socket.on('disconnect', () => subscriber.next({ kind: 'disconnected' }));
      socket.on('connect_error', (err) => subscriber.next({ kind: 'error', message: err.message }));
      socket.on(GameSocketEvent.Update, (update: GameUpdate) =>
        subscriber.next({ kind: 'update', update }),
      );
      socket.on(GameSocketEvent.Presence, (presence: GamePresence) =>
        subscriber.next({ kind: 'presence', presence }),
      );

      return () => socket.disconnect();
    });
  }
}
