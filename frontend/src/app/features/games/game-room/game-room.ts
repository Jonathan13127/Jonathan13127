import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, input, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { errorMessage } from '../../../core/api/error-message';
import { GamesService } from '../../../core/api/games.service';
import { AuthService } from '../../../core/auth/auth.service';
import { GameSocketMessage, GameSocketService } from '../../../core/realtime/game-socket.service';
import {
  Dossier,
  GAME_STATUS_LABELS,
  GameUpdate,
  GameUpdateType,
  GameView,
} from '@enquetes/shared';
import { AssetViewer } from '../../../shared/asset-viewer/asset-viewer';

/** Nombre d'événements gardés dans le fil d'activité. */
const FEED_SIZE = 8;

interface FeedItem {
  id: number;
  at: string;
  text: string;
}

@Component({
  selector: 'app-game-room',
  imports: [RouterLink, FormsModule, DatePipe, AssetViewer],
  templateUrl: './game-room.html',
})
export class GameRoom implements OnInit {
  private readonly gamesApi = inject(GamesService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly sockets = inject(GameSocketService);
  private readonly auth = inject(AuthService);
  private watching = false;
  private feedId = 0;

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
  /** Indice révélé (par moi ou un coéquipier). */
  protected readonly hint = signal<string | null>(null);
  protected readonly copied = signal(false);

  /** Temps réel (coop) : connexion, joueurs connectés, fil d'activité. */
  protected readonly live = signal<'off' | 'connecting' | 'on' | 'lost'>('off');
  protected readonly online = signal<ReadonlySet<string>>(new Set());
  protected readonly feed = signal<FeedItem[]>([]);

  protected readonly inviteLink = computed(() => {
    const code = this.game()?.joinCode;
    return code ? `${location.origin}/rejoindre/${code}` : '';
  });

  ngOnInit(): void {
    this.refresh();
  }

  start(): void {
    this.run(this.gamesApi.start(this.id()));
  }

  abandon(): void {
    if (!confirm('Abandonner cette partie pour toute l’équipe ?')) return;
    this.run(this.gamesApi.abandon(this.id()));
  }

  showHint(): void {
    if (
      this.game()?.mode === 'coop' &&
      !confirm('Révéler l’indice ? Il sera montré à toute l’équipe.')
    ) {
      return;
    }
    this.gamesApi.hint(this.id()).subscribe({
      next: ({ hint }) => this.hint.set(hint),
      error: (err: unknown) => this.actionError.set(errorMessage(err)),
    });
  }

  submitAnswer(): void {
    const value = this.answer().trim();
    if (!value) return;
    this.busy.set(true);
    this.feedback.set(null);
    this.gamesApi.answer(this.id(), value).subscribe({
      next: ({ correct, game }) => {
        this.busy.set(false);
        this.feedback.set(
          correct
            ? { ok: true, text: 'Bonne déduction ! Affaire résolue.' }
            : { ok: false, text: 'Ce n’est pas ça. Relisez les pièces du dossier.' },
        );
        if (correct) this.answer.set('');
        this.applyGame(game);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        if (err instanceof HttpErrorResponse && err.status === 409) {
          this.feedback.set({ ok: true, text: 'Un coéquipier vient de résoudre l’affaire.' });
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

  /** Coop : suit la partie en direct (ouvert une fois, fermé en quittant la page). */
  private watch(gameId: string): void {
    this.watching = true;
    this.live.set('connecting');
    this.sockets
      .watch(gameId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((message) => this.onSocket(message));
  }

  private onSocket(message: GameSocketMessage): void {
    switch (message.kind) {
      case 'connected':
        this.live.set('on');
        // Rattrape ce qui a pu se passer pendant une coupure.
        this.refresh();
        break;
      case 'disconnected':
      case 'error':
        this.live.set('lost');
        break;
      case 'presence':
        this.online.set(new Set(message.presence.online));
        break;
      case 'update':
        this.onUpdate(message.update);
        break;
    }
  }

  private onUpdate(u: GameUpdate): void {
    const mine = u.actor?.id === this.auth.user()?.id;
    if (!mine) {
      this.feed.update((items) =>
        [{ id: ++this.feedId, at: u.at, text: describe(u) }, ...items].slice(0, FEED_SIZE),
      );
    }
    switch (u.type) {
      case GameUpdateType.WrongAnswer:
        return; // rien ne change dans la partie
      case GameUpdateType.HintUsed:
        this.hint.set(u.hint ?? null);
        break;
      case GameUpdateType.Solved:
        if (!mine) {
          this.answer.set('');
          this.feedback.set(null);
        }
        break;
    }
    this.refresh();
  }

  private refresh(): void {
    this.gamesApi.get(this.id()).subscribe({
      next: (g) => this.applyGame(g),
      error: (err: unknown) => this.loadError.set(errorMessage(err)),
    });
  }

  /** Met à jour la partie et recharge le dossier si son statut a changé. */
  private applyGame(g: GameView): void {
    const prev = this.game();
    this.game.set(g);
    if (g.mode === 'coop' && !this.watching && (g.status === 'lobby' || g.status === 'en_cours')) {
      this.watch(g.id);
    }
    const changed = !prev || prev.status !== g.status;
    if (g.status !== 'lobby' && (changed || !this.dossier())) {
      this.gamesApi.dossier(g.id).subscribe({
        next: (d) => {
          this.dossier.set(d);
          if (d.hint) this.hint.set(d.hint);
        },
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

/** Phrase du fil d'activité pour un événement d'un coéquipier. */
function describe(u: GameUpdate): string {
  const who = u.actor?.displayName ?? 'Le back-office';
  switch (u.type) {
    case GameUpdateType.PlayerJoined:
      return `${who} a rejoint la partie`;
    case GameUpdateType.Started:
      return `${who} a lancé l'enquête`;
    case GameUpdateType.WrongAnswer:
      return `${who} a proposé « ${u.answer} » : raté`;
    case GameUpdateType.HintUsed:
      return `${who} a révélé l'indice`;
    case GameUpdateType.Solved:
      return `${who} a résolu l'affaire avec « ${u.answer} » !`;
    case GameUpdateType.Abandoned:
      return `${who} a abandonné la partie`;
    case GameUpdateType.Closed:
      return 'La partie a été fermée : le dossier est repassé en écriture';
  }
}
