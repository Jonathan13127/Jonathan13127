import { z } from 'zod';

const lon = z.coerce.number().min(-180).max(180);
const lat = z.coerce.number().min(-90).max(90);

export const searchQuerySchema = z.object({
  q: z.string().trim().min(2).max(200),
  lat: lat.optional(),
  lon: lon.optional(),
  limit: z.coerce.number().int().min(1).max(10).default(6),
});
export type SearchQuery = z.infer<typeof searchQuerySchema>;

/** "lon,lat" pair, as OSRM and GeoJSON order coordinates. */
const lonLat = z
  .string()
  .regex(/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/, 'expected "lon,lat"')
  .transform((s) => s.split(',').map(Number) as [number, number])
  .refine(([x, y]) => Math.abs(x) <= 180 && Math.abs(y) <= 90, 'coordinates out of range');

export const routeQuerySchema = z.object({
  from: lonLat,
  to: lonLat,
  profile: z.enum(['driving', 'walking', 'cycling']).default('driving'),
});
export type RouteQuery = z.infer<typeof routeQuerySchema>;

export interface Place {
  id: string;
  name: string;
  label: string;
  type: string;
  lon: number;
  lat: number;
}

export interface RouteResult {
  distance: number; // meters
  duration: number; // seconds
  geometry: { type: 'LineString'; coordinates: [number, number][] };
}
