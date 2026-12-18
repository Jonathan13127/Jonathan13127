import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  untracked,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { AttributionControl, GeoJSONSource, LngLatBounds, Map as MlMap, Marker, setWorkerUrl } from 'maplibre-gl';
import type { Feature } from 'geojson';
import type { Destination, Favorite, LonLat, RouteResult } from '../core/models';
import { PALETTE } from './map-palette';
import { buildMapStyle } from './map-style';

// MapLibre 6 loads its worker next to its own module, which the Angular bundler moves.
// angular.json copies the worker to /maplibre/, so point MapLibre at that copy.
setWorkerUrl(new URL('maplibre/maplibre-gl-worker.mjs', document.baseURI).href);

/** Fallback view when geolocation is unavailable: Miami, the real-world city closest to the theme. */
const DEFAULT_CENTER: LonLat = [-80.19, 25.77];

@Component({
  selector: 'app-map-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'absolute inset-0 block' },
  template: `
    <div #container class="h-full w-full"></div>

    <div class="absolute right-4 top-4 z-10 flex gap-px sm:flex-col">
      <!-- Pinch-to-zoom covers phones, so the zoom buttons only show from the sm breakpoint. -->
      <div class="hidden flex-col gap-px sm:flex sm:mb-2">
        <button type="button" class="map-btn" (click)="zoomBy(1)" aria-label="Zoom avant">+</button>
        <button type="button" class="map-btn" (click)="zoomBy(-1)" aria-label="Zoom arrière">&minus;</button>
      </div>
      <button type="button" class="map-btn" (click)="locate.emit()" aria-label="Ma position" title="Ma position">
        <svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
        </svg>
      </button>
      <button type="button" class="map-btn" (click)="resetNorth()" aria-label="Nord en haut" title="Nord en haut">
        <svg viewBox="0 0 24 24" class="size-5" [style.transform]="'rotate(' + -bearing() + 'deg)'">
          <path d="M12 3l4 9h-8z" class="fill-waypoint" /><path d="M12 21l-4-9h8z" fill="currentColor" />
        </svg>
      </button>
    </div>
  `,
})
export class MapView {
  readonly start = input<LonLat | null>(null);
  readonly destination = input<Destination | null>(null);
  readonly route = input<RouteResult | null>(null);
  readonly favorites = input<Favorite[]>([]);

  /** Left click on the map: new waypoint. */
  readonly pick = output<LonLat>();
  /** Right click on the map: new start point. */
  readonly pickStart = output<LonLat>();
  readonly favoriteSelected = output<Favorite>();
  readonly locate = output<void>();

  protected readonly bearing = signal(0);
  private readonly container = viewChild.required<ElementRef<HTMLElement>>('container');
  private readonly ready = signal(false);
  private map?: MlMap;
  private startMarker?: Marker;
  private destMarker?: Marker;
  private favoriteMarkers: Marker[] = [];
  /** A view asked for before the map finished loading, applied once it has. */
  private pendingView?: { center: LonLat; zoom: number };

  constructor() {
    afterNextRender(() => this.init());
    inject(DestroyRef).onDestroy(() => this.map?.remove());

    effect(() => {
      if (!this.ready()) return;
      this.startMarker = placeMarker(this.map!, this.startMarker, this.start(), () => markerEl('start'));
    });

    effect(() => {
      if (!this.ready()) return;
      const d = this.destination();
      this.destMarker = placeMarker(this.map!, this.destMarker, d ? [d.lon, d.lat] : null, () => markerEl('waypoint'));
    });

    effect(() => {
      if (!this.ready()) return;
      const route = this.route();
      this.map!.getSource<GeoJSONSource>('route')?.setData({
        type: 'FeatureCollection',
        features: route ? routeFeatures(route, this.start(), this.destination()) : [],
      });
    });

    effect(() => {
      if (!this.ready()) return;
      this.favoriteMarkers.forEach((m) => m.remove());
      this.favoriteMarkers = this.favorites().map((fav) => {
        const el = markerEl('favorite', fav.name);
        // Keep the click on the blip: it must not also drop a waypoint on the map below.
        for (const type of ['mousedown', 'mouseup', 'click', 'contextmenu']) {
          el.addEventListener(type, (e) => e.stopPropagation());
        }
        el.addEventListener('click', () => this.favoriteSelected.emit(fav));
        return new Marker({ element: el }).setLngLat([fav.lon, fav.lat]).addTo(this.map!);
      });
    });
  }

  /** Frames each new route once, without fighting the user when they pan afterwards. */
  private readonly fitOnNewRoute = effect(() => {
    const route = this.route();
    if (this.ready() && route) untracked(() => this.fitRoute(route));
  });

  flyTo(lonLat: LonLat, zoom = 15): void {
    if (!this.map) {
      this.pendingView = { center: lonLat, zoom };
      return;
    }
    this.map.flyTo({ center: lonLat, zoom: Math.max(zoom, this.map.getZoom()), speed: 1.4 });
  }

  protected zoomBy(delta: number): void {
    this.map?.easeTo({ zoom: this.map.getZoom() + delta, duration: 250 });
  }

  protected resetNorth(): void {
    this.map?.easeTo({ bearing: 0, pitch: 0, duration: 300 });
  }

  private init(): void {
    const map = new MlMap({
      container: this.container().nativeElement,
      style: buildMapStyle(),
      center: DEFAULT_CENTER,
      zoom: 11,
      attributionControl: false,
      maxPitch: 0,
    });
    map.addControl(new AttributionControl({ compact: true }), 'bottom-right');
    map.on('rotate', () => this.bearing.set(map.getBearing()));
    map.on('click', (e) => this.pick.emit([e.lngLat.lng, e.lngLat.lat]));
    map.on('contextmenu', (e) => {
      e.preventDefault();
      this.pickStart.emit([e.lngLat.lng, e.lngLat.lat]);
    });
    map.on('load', () => {
      map.addSource('route', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      const layout = { 'line-cap': 'round', 'line-join': 'round' } as const;
      map.addLayer(
        {
          id: 'route-gap', type: 'line', source: 'route', filter: ['==', ['get', 'kind'], 'gap'],
          layout: { 'line-cap': 'round' },
          paint: { 'line-color': PALETTE.waypoint, 'line-width': 2.5, 'line-dasharray': [0.5, 2] },
        },
        'label-road',
      );
      map.addLayer(
        { id: 'route-casing', filter: ['==', ['get', 'kind'], 'route'], type: 'line', source: 'route', layout, paint: { 'line-color': PALETTE.road, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 6, 16, 14] } },
        'label-road',
      );
      map.addLayer(
        { id: 'route-line', filter: ['==', ['get', 'kind'], 'route'], type: 'line', source: 'route', layout, paint: { 'line-color': PALETTE.waypoint, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 3.5, 16, 9] } },
        'label-road',
      );
      this.map = map;
      if (this.pendingView) map.jumpTo(this.pendingView);
      this.ready.set(true);
    });
  }

  private fitRoute(route: RouteResult): void {
    const bounds = route.geometry.coordinates.reduce(
      (b, c) => b.extend(c),
      new LngLatBounds(route.geometry.coordinates[0], route.geometry.coordinates[0]),
    );
    const narrow = window.innerWidth < 640;
    this.map?.fitBounds(bounds, {
      padding: narrow ? { top: 140, bottom: 230, left: 40, right: 40 } : { top: 100, bottom: 100, left: 420, right: 100 },
      maxZoom: 16,
      duration: 800,
    });
  }
}

/**
 * The route line, plus dotted "gap" segments from the markers to where OSRM snapped them onto the road
 * network (a point clicked in a park or in the sea is not on a road).
 */
function routeFeatures(route: RouteResult, start: LonLat | null, dest: Destination | null): Feature[] {
  const coords = route.geometry.coordinates;
  const features: Feature[] = [{ type: 'Feature', properties: { kind: 'route' }, geometry: route.geometry }];
  const gap = (a: LonLat, b: LonLat): Feature => ({
    type: 'Feature',
    properties: { kind: 'gap' },
    geometry: { type: 'LineString', coordinates: [a, b] },
  });
  if (start) features.push(gap(start, coords[0]));
  if (dest) features.push(gap(coords[coords.length - 1], [dest.lon, dest.lat]));
  return features;
}

function placeMarker(map: MlMap, marker: Marker | undefined, at: LonLat | null, el: () => HTMLElement): Marker | undefined {
  if (!at) {
    marker?.remove();
    return undefined;
  }
  return (marker ?? new Marker({ element: el() }).setLngLat(at).addTo(map)).setLngLat(at);
}

function markerEl(kind: 'start' | 'waypoint' | 'favorite', title?: string): HTMLElement {
  const el = document.createElement('div');
  el.className = `blip blip-${kind}`;
  if (title) {
    el.title = title;
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', `Favori : ${title}`);
  }
  if (kind === 'favorite') {
    el.innerHTML = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/></svg>';
  }
  return el;
}
