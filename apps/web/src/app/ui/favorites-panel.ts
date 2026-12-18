import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import type { Favorite } from '../core/models';

@Component({
  selector: 'app-favorites-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="panel">
      <button
        type="button"
        class="flex w-full items-center justify-between px-4 py-3 font-display text-sm font-semibold uppercase tracking-[0.2em] text-white"
        [attr.aria-expanded]="expanded()"
        (click)="expanded.update((v) => !v)"
      >
        <span class="flex items-center gap-2">
          <svg viewBox="0 0 24 24" class="size-4 text-waypoint"><path fill="currentColor" d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z" /></svg>
          Favoris
          <span class="text-white/40">{{ favorites().length }}</span>
        </span>
        <svg viewBox="0 0 24 24" class="size-4 transition-transform" [class.rotate-180]="expanded()" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M6 9l6 6 6-6" /></svg>
      </button>

      @if (expanded()) {
        <ul class="max-h-64 overflow-y-auto border-t border-white/10">
          @for (fav of favorites(); track fav.id) {
            <li class="group flex items-center hover:bg-white/10">
              <button type="button" class="min-w-0 flex-1 px-4 py-2 text-left" (click)="select.emit(fav)">
                <div class="truncate font-display text-base font-semibold uppercase tracking-wide text-white">{{ fav.name }}</div>
                @if (fav.label) {
                  <div class="truncate text-xs text-white/50">{{ fav.label }}</div>
                }
              </button>
              <button
                type="button"
                class="icon-btn mr-2 opacity-60 group-hover:opacity-100"
                (click)="remove.emit(fav)"
                [attr.aria-label]="'Supprimer ' + fav.name"
                title="Supprimer"
              >
                <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" /></svg>
              </button>
            </li>
          } @empty {
            <li class="px-4 py-3 text-xs text-white/50">Pose un waypoint puis ajoute-le aux favoris.</li>
          }
        </ul>
      }
    </div>
  `,
})
export class FavoritesPanel {
  readonly favorites = input<Favorite[]>([]);
  readonly select = output<Favorite>();
  readonly remove = output<Favorite>();
  protected readonly expanded = signal(false);
}
