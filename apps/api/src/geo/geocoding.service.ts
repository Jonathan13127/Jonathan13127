import { Injectable } from '@nestjs/common';
import { fetchJson } from '../common/fetch-json.js';
import { TtlCache } from '../common/ttl-cache.js';
import type { Place, SearchQuery } from './geo.schemas.js';

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: {
    osm_id: number;
    osm_type: string;
    name?: string;
    street?: string;
    housenumber?: string;
    postcode?: string;
    city?: string;
    state?: string;
    country?: string;
    osm_value?: string;
  };
}

/** Address search backed by Photon (OpenStreetMap data, no API key). */
@Injectable()
export class GeocodingService {
  private readonly baseUrl = process.env.PHOTON_URL ?? 'https://photon.komoot.io/api';
  private readonly cache = new TtlCache<Place[]>(10 * 60_000);

  async search(query: SearchQuery): Promise<Place[]> {
    const url = new URL(this.baseUrl);
    url.searchParams.set('q', query.q);
    url.searchParams.set('limit', String(query.limit));
    url.searchParams.set('lang', 'fr');
    if (query.lat !== undefined && query.lon !== undefined) {
      url.searchParams.set('lat', query.lat.toFixed(3));
      url.searchParams.set('lon', query.lon.toFixed(3));
    }

    const key = url.search;
    const cached = this.cache.get(key);
    if (cached) return cached;

    const body = await fetchJson<{ features: PhotonFeature[] }>(url);
    const places = body.features.map(toPlace);
    this.cache.set(key, places);
    return places;
  }
}

export function toPlace(f: PhotonFeature): Place {
  const p = f.properties;
  const street = [p.housenumber, p.street].filter(Boolean).join(' ');
  const name = p.name ?? (street || p.city || 'Lieu sans nom');
  const label = [p.name ? street : '', [p.postcode, p.city].filter(Boolean).join(' '), p.country]
    .filter((s) => s && s !== name)
    .join(', ');
  return {
    id: `${p.osm_type}${p.osm_id}`,
    name,
    label,
    type: p.osm_value ?? 'place',
    lon: f.geometry.coordinates[0],
    lat: f.geometry.coordinates[1],
  };
}
