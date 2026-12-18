import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { errorMessage } from '../../../core/api/error-message';
import { GamesService } from '../../../core/api/games.service';
import { GAME_STATUS_LABELS } from '../../../core/models';

@Component({
  selector: 'app-game-list',
  imports: [RouterLink, FormsModule, DatePipe],
  templateUrl: './game-list.html',
})
export class GameList {
  private readonly gamesApi = inject(GamesService);
  private readonly router = inject(Router);

  protected readonly statusLabels = GAME_STATUS_LABELS;
  protected readonly games = rxResource({ stream: () => this.gamesApi.mine() });

  protected readonly code = signal('');
  protected readonly joining = signal(false);
  protected readonly joinError = signal<string | null>(null);

  join(): void {
    const code = this.code().trim().toUpperCase();
    if (code.length !== 6) {
      this.joinError.set('Le code fait 6 caractères.');
      return;
    }
    this.joining.set(true);
    this.joinError.set(null);
    this.gamesApi.join(code).subscribe({
      next: (game) => void this.router.navigate(['/parties', game.id]),
      error: (err: unknown) => {
        this.joinError.set(errorMessage(err));
        this.joining.set(false);
      },
    });
  }
}
