import { Component, inject, input, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { errorMessage } from '../../../core/api/error-message';
import { GamesService } from '../../../core/api/games.service';

/** Lien d'invitation /rejoindre/:code : rejoint la partie puis ouvre la salle. */
@Component({
  selector: 'app-join',
  imports: [RouterLink],
  template: `
    @if (error(); as message) {
      <section class="card auth-card">
        <h1>Impossible de rejoindre</h1>
        <p class="alert alert--error">{{ message }}</p>
        <a routerLink="/tableau-de-bord" class="btn btn--ghost">Retour au tableau de bord</a>
      </section>
    } @else {
      <p class="muted">Connexion à la partie {{ code() }}…</p>
    }
  `,
})
export class Join implements OnInit {
  private readonly gamesApi = inject(GamesService);
  private readonly router = inject(Router);

  readonly code = input.required<string>();
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.gamesApi.join(this.code()).subscribe({
      next: (game) => void this.router.navigate(['/parties', game.id], { replaceUrl: true }),
      error: (err: unknown) => this.error.set(errorMessage(err)),
    });
  }
}
