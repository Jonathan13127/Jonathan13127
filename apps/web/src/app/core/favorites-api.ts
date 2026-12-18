import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { Destination, Favorite } from './models';

@Injectable({ providedIn: 'root' })
export class FavoritesApi {
  private readonly http = inject(HttpClient);

  readonly list = httpResource<Favorite[]>(() => '/api/favorites', { defaultValue: [] });

  async add(dest: Destination): Promise<void> {
    await firstValueFrom(
      this.http.post<Favorite>('/api/favorites', { name: dest.name, label: dest.label, lon: dest.lon, lat: dest.lat }),
    );
    this.list.reload();
  }

  async remove(id: number): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`/api/favorites/${id}`));
    this.list.reload();
  }
}
