import { HttpErrorResponse, httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from '@angular/core';
import { FavoritesApi } from './core/favorites-api';
import { formatCoords } from './core/format';
import type { Destination, Favorite, LonLat, Place, RouteResult } from './core/models';
import { MapView } from './map/map-view';
import { FavoritesPanel } from './ui/favorites-panel';
import { RouteCard } from './ui/route-card';
import { SearchBox } from './ui/search-box';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MapView, SearchBox, RouteCard, FavoritesPanel],
  templateUrl: './app.html',
})
export class App {
  private readonly favoritesApi = inject(FavoritesApi);
  private readonly mapView = viewChild.required(MapView);

  protected readonly start = signal<LonLat | null>(null);
  protected readonly startFromGps = signal(false);
  protected readonly destination = signal<Destination | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly favorites = computed(() =>
    this.favoritesApi.list.hasValue() ? this.favoritesApi.list.value() : [],
  );

  protected readonly routeRes = httpResource<RouteResult>(() => {
    const from = this.start();
    const to = this.destination();
    if (!from || !to) return undefined;
    return { url: '/api/route', params: { from: from.join(','), to: `${to.lon},${to.lat}` } };
  });

  protected readonly route = computed(() => (this.routeRes.hasValue() ? this.routeRes.value() : null));

  protected readonly routeError = computed(() => {
    const err = this.routeRes.error();
    if (!err) return null;
    return err instanceof HttpErrorResponse && err.status === 404
      ? 'Aucun itinéraire routier vers ce point.'
      : 'Service d’itinéraire indisponible.';
  });

  protected readonly isSaved = computed(() => {
    const d = this.destination();
    return !!d && this.favorites().some((f) => samePoint(f, d));
  });

  protected readonly startLabel = computed(() => (this.startFromGps() ? 'ma position' : 'point choisi sur la carte'));

  constructor() {
    this.locate(false);
  }

  protected onPick([lon, lat]: LonLat): void {
    this.destination.set({ name: 'Point sur la carte', label: formatCoords(lon, lat), lon, lat });
  }

  protected onPickStart(lonLat: LonLat): void {
    this.start.set(lonLat);
    this.startFromGps.set(false);
  }

  protected onPlace(place: Place): void {
    this.destination.set(place);
    this.mapView().flyTo([place.lon, place.lat]);
  }

  protected onFavorite(fav: Favorite): void {
    this.destination.set({ name: fav.name, label: fav.label, lon: fav.lon, lat: fav.lat });
    this.mapView().flyTo([fav.lon, fav.lat]);
  }

  protected async saveDestination(): Promise<void> {
    const d = this.destination();
    if (!d) return;
    try {
      await this.favoritesApi.add(d);
    } catch {
      this.flash('Impossible d’enregistrer le favori.');
    }
  }

  protected async removeFavorite(fav: Favorite): Promise<void> {
    try {
      await this.favoritesApi.remove(fav.id);
    } catch {
      this.flash('Impossible de supprimer le favori.');
    }
  }

  /** Uses the browser position as start point. `fly` recentres the map on it. */
  protected locate(fly = true): void {
    if (!('geolocation' in navigator)) {
      if (fly) this.flash('Géolocalisation non disponible.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const here: LonLat = [coords.longitude, coords.latitude];
        this.start.set(here);
        this.startFromGps.set(true);
        if (fly || !this.destination()) this.mapView().flyTo(here, 13);
      },
      () => {
        if (fly) this.flash('Position refusée : fais un clic droit pour choisir le départ.');
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  private flash(message: string): void {
    this.notice.set(message);
    setTimeout(() => this.notice.set(null), 4000);
  }
}

function samePoint(a: { lon: number; lat: number }, b: { lon: number; lat: number }): boolean {
  return Math.abs(a.lon - b.lon) < 1e-6 && Math.abs(a.lat - b.lat) < 1e-6;
}
