import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { AppSettings, UpdateSettingsInput } from '@enquetes/shared';

@Injectable({ providedIn: 'root' })
export class SettingsService {
  private readonly http = inject(HttpClient);

  get(): Observable<AppSettings> {
    return this.http.get<AppSettings>('/api/settings');
  }

  update(patch: UpdateSettingsInput): Observable<AppSettings> {
    return this.http.patch<AppSettings>('/api/admin/settings', patch);
  }
}
