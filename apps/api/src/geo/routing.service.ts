import { Injectable, NotFoundException } from '@nestjs/common';
import { fetchJson } from '../common/fetch-json.js';
import { TtlCache } from '../common/ttl-cache.js';
import type { RouteQuery, RouteResult } from './geo.schemas.js';

interface OsrmResponse {
  code: string;
  routes: { distance: number; duration: number; geometry: RouteResult['geometry'] }[];
}

/** Road routing backed by an OSRM server (public demo server by default). */
@Injectable()
export class RoutingService {
  private readonly baseUrl = process.env.OSRM_URL ?? 'https://router.project-osrm.org';
  private readonly cache = new TtlCache<RouteResult>(10 * 60_000);

  async route({ from, to, profile }: RouteQuery): Promise<RouteResult> {
    const coords = `${from.join(',')};${to.join(',')}`;
    const url = new URL(`${this.baseUrl}/route/v1/${profile}/${coords}`);
    url.searchParams.set('overview', 'full');
    url.searchParams.set('geometries', 'geojson');

    const key = url.pathname;
    const cached = this.cache.get(key);
    if (cached) return cached;

    const body = await fetchJson<OsrmResponse>(url);
    const best = body.routes?.[0];
    if (body.code !== 'Ok' || !best) {
      throw new NotFoundException('Aucun itinéraire trouvé entre ces deux points');
    }
    const result: RouteResult = {
      distance: best.distance,
      duration: best.duration,
      geometry: best.geometry,
    };
    this.cache.set(key, result);
    return result;
  }
}
