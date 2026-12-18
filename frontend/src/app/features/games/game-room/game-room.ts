import { Component, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { GamesService } from '../../../core/api/games.service';
import { GAME_STATUS_LABELS } from '../../../core/models';

@Component({
  selector: 'app-game-room',
  imports: [RouterLink],
  templateUrl: './game-room.html',
})
export class GameRoom {
  private readonly gamesApi = inject(GamesService);

  /** Paramètre de route `:id`. */
  readonly id = input.required<string>();

  protected readonly statusLabels = GAME_STATUS_LABELS;
  protected readonly game = rxResource({
    params: () => this.id(),
    stream: ({ params: id }) => this.gamesApi.get(id),
  });
}
