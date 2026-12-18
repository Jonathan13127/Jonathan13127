import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { formatDistance, formatDuration } from '../core/format';
import type { Destination, RouteResult } from '../core/models';

@Component({
  selector: 'app-route-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="panel border-t-4 border-t-waypoint p-4">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <div class="font-display text-xs font-semibold uppercase tracking-[0.25em] text-waypoint">Waypoint</div>
          <div class="truncate font-display text-2xl font-bold uppercase tracking-wide text-white">
            {{ destination().name }}
          </div>
          @if (destination().label) {
            <div class="truncate text-xs text-white/55">{{ destination().label }}</div>
          }
        </div>
        <button type="button" class="icon-btn" (click)="clear.emit()" aria-label="Effacer le waypoint" title="Effacer">
          <svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>

      <div class="mt-3 grid grid-cols-2 gap-px bg-white/10">
        <div class="bg-ink px-3 py-2">
          <div class="label">Distance</div>
          <div class="stat">{{ route() ? distance() : '—' }}</div>
        </div>
        <div class="bg-ink px-3 py-2">
          <div class="label">Durée en voiture</div>
          <div class="stat">{{ route() ? duration() : '—' }}</div>
        </div>
      </div>

      <p class="mt-2 min-h-4 text-xs" [class]="error() ? 'text-waypoint' : 'text-white/55'">
        @if (!hasStart()) {
          Clic droit sur la carte (ou bouton position) pour définir le départ.
        } @else if (loading()) {
          Calcul de l'itinéraire…
        } @else if (error()) {
          {{ error() }}
        } @else if (route()) {
          Départ : {{ startLabel() }}
        }
      </p>

      <button
        type="button"
        class="mt-3 flex w-full items-center justify-center gap-2 bg-white/10 py-2 font-display text-sm font-semibold uppercase tracking-widest text-white transition hover:bg-waypoint disabled:opacity-40 disabled:hover:bg-white/10"
        [disabled]="saved()"
        (click)="save.emit()"
      >
        <svg viewBox="0 0 24 24" class="size-4"><path fill="currentColor" d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z" /></svg>
        {{ saved() ? 'Dans les favoris' : 'Ajouter aux favoris' }}
      </button>
    </div>
  `,
})
export class RouteCard {
  readonly destination = input.required<Destination>();
  readonly route = input<RouteResult | null>(null);
  readonly loading = input(false);
  readonly error = input<string | null>(null);
  readonly hasStart = input(false);
  readonly startLabel = input('');
  readonly saved = input(false);

  readonly clear = output<void>();
  readonly save = output<void>();

  protected readonly distance = computed(() => formatDistance(this.route()?.distance ?? 0));
  protected readonly duration = computed(() => formatDuration(this.route()?.duration ?? 0));
}
