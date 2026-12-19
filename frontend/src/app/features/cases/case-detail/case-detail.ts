import { Component, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { CasesService } from '../../../core/api/cases.service';
import { errorMessage } from '../../../core/api/error-message';
import { GamesService } from '../../../core/api/games.service';
import { GameMode, maxPoints } from '@enquetes/shared';

@Component({
  selector: 'app-case-detail',
  imports: [RouterLink],
  templateUrl: './case-detail.html',
})
export class CaseDetail {
  private readonly casesApi = inject(CasesService);
  private readonly gamesApi = inject(GamesService);
  private readonly router = inject(Router);

  /** Paramètre de route `:id`. */
  readonly id = input.required<string>();

  protected readonly caseFile = rxResource({
    params: () => this.id(),
    stream: ({ params: id }) => this.casesApi.get(id),
  });

  protected readonly maxPoints = maxPoints;
  protected readonly starting = signal<GameMode | null>(null);
  protected readonly error = signal<string | null>(null);

  start(mode: GameMode): void {
    this.starting.set(mode);
    this.error.set(null);
    this.gamesApi.create(this.id(), mode).subscribe({
      next: (game) => void this.router.navigate(['/parties', game.id]),
      error: (err: unknown) => {
        this.error.set(errorMessage(err));
        this.starting.set(null);
      },
    });
  }
}
