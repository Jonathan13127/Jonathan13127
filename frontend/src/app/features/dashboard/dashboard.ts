import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { errorMessage } from '../../core/api/error-message';
import { GamesService } from '../../core/api/games.service';
import { SettingsService } from '../../core/api/settings.service';
import { AuthService } from '../../core/auth/auth.service';
import { DIFFICULTIES, GAME_STATUS_LABELS, GameMode, ROLE_LABELS } from '@enquetes/shared';

/** Lignes d'historique des points affichées. */
const SCORE_HISTORY_SIZE = 15;

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, FormsModule, DatePipe],
  templateUrl: './dashboard.html',
})
export class Dashboard {
  private readonly gamesApi = inject(GamesService);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthService);

  protected readonly statusLabels = GAME_STATUS_LABELS;
  protected readonly roleLabels = ROLE_LABELS;
  protected readonly difficulties = DIFFICULTIES;
  protected readonly data = rxResource({ stream: () => this.gamesApi.dashboard() });
  private readonly settingsApi = inject(SettingsService);
  /** Coop éteinte pour toute l'app : on masque « Rejoindre une partie ». */
  protected readonly settings = rxResource({ stream: () => this.settingsApi.get() });

  protected readonly scoreTabs: { mode: GameMode | 'all'; label: string }[] = [
    { mode: 'all', label: 'Tout' },
    { mode: 'solo', label: 'Solo' },
    { mode: 'coop', label: 'Coop' },
  ];
  /** Filtre de l'historique des points : tout, solo ou coop. */
  protected readonly scoreMode = signal<GameMode | 'all'>('all');
  protected readonly scoreHistory = computed(() => {
    const mode = this.scoreMode();
    const history = this.data.value()?.scores.history ?? [];
    return history.filter((h) => mode === 'all' || h.mode === mode).slice(0, SCORE_HISTORY_SIZE);
  });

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
