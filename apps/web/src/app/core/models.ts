export type LonLat = [number, number];

export interface Place {
  id: string;
  name: string;
  label: string;
  type: string;
  lon: number;
  lat: number;
}

export interface RouteResult {
  distance: number;
  duration: number;
  geometry: { type: 'LineString'; coordinates: LonLat[] };
}

export interface Favorite {
  id: number;
  name: string;
  label: string;
  lon: number;
  lat: number;
  createdAt: string;
}

/** The point the route goes to: a searched place, a favorite or a map click. */
export interface Destination {
  name: string;
  label: string;
  lon: number;
  lat: number;
}
