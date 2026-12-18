const nf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

export function formatDistance(meters: number): string {
  return meters < 1000 ? `${Math.round(meters)} m` : `${nf.format(meters / 1000)} km`;
}

export function formatDuration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
}

export function formatCoords(lon: number, lat: number): string {
  return `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
}
