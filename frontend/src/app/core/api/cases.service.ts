import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { CaseSummary, Difficulty } from '@enquetes/shared';

@Injectable({ providedIn: 'root' })
export class CasesService {
  private readonly http = inject(HttpClient);

  list(difficulty?: Difficulty): Observable<CaseSummary[]> {
    const params = difficulty ? new HttpParams().set('difficulty', difficulty) : undefined;
    return this.http.get<CaseSummary[]>('/api/cases', { params });
  }

  get(id: string): Observable<CaseSummary> {
    return this.http.get<CaseSummary>(`/api/cases/${id}`);
  }
}
