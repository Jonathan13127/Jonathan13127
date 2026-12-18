import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import type { LonLat, Place } from '../core/models';

@Component({
  selector: 'app-search-box',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="panel flex items-center gap-3 px-4">
      <svg viewBox="0 0 24 24" class="size-5 shrink-0 text-white/60" fill="none" stroke="currentColor" stroke-width="2.2">
        <circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" />
      </svg>
      <input
        type="search"
        class="h-12 w-full bg-transparent font-display text-lg uppercase tracking-wider text-white placeholder:text-white/40 focus:outline-none"
        placeholder="Rechercher un lieu"
        autocomplete="off"
        role="combobox"
        aria-controls="search-results"
        [attr.aria-expanded]="open()"
        [value]="query()"
        (input)="onInput($any($event.target).value)"
        (keydown)="onKey($event)"
        (focus)="focused.set(true)"
        (blur)="focused.set(false)"
      />
      @if (results.isLoading()) {
        <span class="size-4 shrink-0 animate-spin rounded-full border-2 border-white/20 border-t-waypoint"></span>
      }
    </div>

    @if (open()) {
      <ul id="search-results" role="listbox" class="panel mt-px max-h-80 overflow-y-auto py-1">
        @for (place of places(); track place.id; let i = $index) {
          <li
            role="option"
            [attr.aria-selected]="i === active()"
            class="cursor-pointer border-l-4 px-4 py-2"
            [class]="i === active() ? 'border-waypoint bg-white/10' : 'border-transparent'"
            (mousedown)="$event.preventDefault(); choose(place)"
            (mouseenter)="active.set(i)"
          >
            <div class="font-display text-base font-semibold uppercase tracking-wide text-white">{{ place.name }}</div>
            @if (place.label) {
              <div class="truncate text-xs text-white/55">{{ place.label }}</div>
            }
          </li>
        } @empty {
          <li class="px-4 py-3 font-display text-sm uppercase tracking-wider text-white/50">
            {{ results.error() ? 'Recherche indisponible' : 'Aucun résultat' }}
          </li>
        }
      </ul>
    }
  `,
})
export class SearchBox {
  /** Biases results towards this point (usually the map centre or the user). */
  readonly near = input<LonLat | null>(null);
  readonly selected = output<Place>();

  protected readonly query = signal('');
  protected readonly focused = signal(false);
  protected readonly active = signal(0);

  private readonly debounced = toSignal(toObservable(this.query).pipe(debounceTime(250), distinctUntilChanged()), {
    initialValue: '',
  });

  protected readonly results = httpResource<Place[]>(() => {
    const q = this.debounced().trim();
    if (q.length < 2) return undefined;
    const params: Record<string, string> = { q };
    const near = this.near();
    if (near) {
      params['lon'] = near[0].toFixed(3);
      params['lat'] = near[1].toFixed(3);
    }
    return { url: '/api/search', params };
  });

  protected readonly places = computed(() => (this.results.hasValue() ? this.results.value() : []));
  protected readonly open = computed(
    () => this.focused() && this.debounced().trim().length >= 2 && !this.results.isLoading(),
  );

  protected onInput(value: string): void {
    this.query.set(value);
    this.active.set(0);
  }

  protected onKey(e: KeyboardEvent): void {
    const count = this.places().length;
    if (e.key === 'ArrowDown' && count) {
      e.preventDefault();
      this.active.update((i) => (i + 1) % count);
    } else if (e.key === 'ArrowUp' && count) {
      e.preventDefault();
      this.active.update((i) => (i - 1 + count) % count);
    } else if (e.key === 'Enter' && count) {
      this.choose(this.places()[this.active()]);
    } else if (e.key === 'Escape') {
      (e.target as HTMLInputElement).blur();
    }
  }

  protected choose(place: Place): void {
    this.selected.emit(place);
    this.query.set(place.name);
    this.focused.set(false);
    (document.activeElement as HTMLElement | null)?.blur();
  }
}
