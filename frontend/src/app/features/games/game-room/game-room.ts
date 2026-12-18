import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { errorMessage } from '../../../core/api/error-message';
import { GamesService } from '../../../core/api/games.service';
import { Dossier, GAME_STATUS_LABELS, GameView, PlayerStep } from '../../../core/models';
import { AssetViewer } from '../../../shared/asset-viewer/asset-viewer';

/** Intervalle de rafraîchissement en coop (en attendant le temps réel). */
const POLL_MS = 4000;

@Component({
  selector: 'app-game-room',
  imports: [RouterLink, FormsModule, DatePipe, AssetViewer],
  templateUrl: './game-room.html',
})
export class GameRoom implements OnInit {
  private readonly gamesApi = inject(GamesService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** Paramètre de route `:id`. */
  readonly id = input.required<string>();

  protected readonly statusLabels = GAME_STATUS_LABELS;
  protected readonly game = signal<GameView | null>(null);
  protected readonly dossier = signal<Dossier | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected readonly answer = signal('');
  protected readonly feedback = signal<{ ok: boolean; text: string } | null>(null);
  protected readonly hints = signal<Record<number, string>>({});
  protected readonly copied = signal(false);

  protected readonly currentStep = computed<PlayerStep | undefined>(() => {
    const g = this.game();
    return g?.status === 'en_cours'
      ? this.dossier()?.steps.find((s) => s.position === g.progress.current)
      : undefined;
  });

  /** Médias communs à toute l'enquête. */
  protected readonly commonAssets = computed(
    () => this.dossier()?.assets.filter((a) => !a.stepId) ?? [],
  );

  protected readonly inviteLink = computed(() => {
    const code = this.game()?.joinCode;
    return code ? `${location.origin}/rejoindre/${code}` : '';
  });

  ngOnInit(): void {
    this.refresh();
    const timer = setInterval(() => {
      const g = this.game();
      if (g?.mode === 'coop' && (g.status === 'lobby' || g.status === 'en_cours')) this.refresh();
    }, POLL_MS);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  assetsOf(stepId: string) {
    return this.dossier()?.assets.filter((a) => a.stepId === stepId) ?? [];
  }

  start(): void {
    this.run(this.gamesApi.start(this.id()));
  }

  abandon(): void {
    if (!confirm('Abandonner cette partie pour toute l’équipe ?')) return;
    this.run(this.gamesApi.abandon(this.id()));
  }

  showHint(position: number): void {
    this.gamesApi.hint(this.id(), position).subscribe({
      next: ({ hint }) =>
        this.hints.update((h) => ({ ...h, [position]: hint ?? 'Pas d’indice pour cette étape.' })),
      error: (err: unknown) => this.actionError.set(errorMessage(err)),
    });
  }

  submitAnswer(step: PlayerStep): void {
    const value = this.answer().trim();
    if (!value) return;
    this.busy.set(true);
    this.feedback.set(null);
    this.gamesApi.answer(this.id(), step.position, value).subscribe({
      next: ({ correct, game }) => {
        this.busy.set(false);
        this.feedback.set(
          correct
            ? { ok: true, text: 'Bonne déduction ! Étape validée.' }
            : { ok: false, text: 'Ce n’est pas ça. Relisez les pièces du dossier.' },
        );
        if (correct) this.answer.set('');
        this.applyGame(game);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        if (err instanceof HttpErrorResponse && err.status === 409) {
          this.feedback.set({ ok: true, text: 'Un coéquipier vient de résoudre cette étape.' });
          this.answer.set('');
          this.refresh();
        } else {
          this.feedback.set({ ok: false, text: errorMessage(err) });
        }
      },
    });
  }

  async copyInvite(): Promise<void> {
    await navigator.clipboard.writeText(this.inviteLink());
    this.copied.set(true);
    setTimeout(() => this.copied.set(false), 2000);
  }

  private refresh(): void {
    this.gamesApi.get(this.id()).subscribe({
      next: (g) => this.applyGame(g),
      error: (err: unknown) => this.loadError.set(errorMessage(err)),
    });
  }

  /** Met à jour la partie et recharge le dossier si la progression a changé. */
  private applyGame(g: GameView): void {
    const prev = this.game();
    this.game.set(g);
    const changed =
      !prev || prev.progress.current !== g.progress.current || prev.status !== g.status;
    if (g.status !== 'lobby' && (changed || !this.dossier())) {
      this.gamesApi.dossier(g.id).subscribe({
        next: (d) => this.dossier.set(d),
        error: (err: unknown) => this.actionError.set(errorMessage(err)),
      });
    }
  }

  private run(action: ReturnType<GamesService['start']>): void {
    this.busy.set(true);
    this.actionError.set(null);
    action.subscribe({
      next: (g) => {
        this.busy.set(false);
        this.applyGame(g);
        if (g.status === 'abandonnee') void this.router.navigateByUrl('/tableau-de-bord');
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.actionError.set(errorMessage(err));
      },
    });
  }
}
