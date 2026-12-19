import { Injectable } from '@nestjs/common';
import { Subject } from 'rxjs';
import type { GameUpdate } from '@enquetes/shared';

/**
 * Bus des événements de partie. Les services publient après avoir enregistré
 * le changement ; GamesGateway les relaie aux joueurs connectés. Les services
 * n'ont pas à connaître Socket.IO.
 */
@Injectable()
export class GameEventsBus {
  private readonly subject = new Subject<GameUpdate>();
  readonly updates$ = this.subject.asObservable();

  publish(update: Omit<GameUpdate, 'at'>): void {
    this.subject.next({ ...update, at: new Date().toISOString() });
  }
}
