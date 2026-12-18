import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { CaseFile, Difficulty } from '../models';

@Injectable({ providedIn: 'root' })
export class CasesService {
  private readonly http = inject(HttpClient);

  list(difficulty?: Difficulty): Observable<CaseFile[]> {
    const params = difficulty ? new HttpParams().set('difficulty', difficulty) : undefined;
    return this.http.get<CaseFile[]>('/api/cases', { params });
  }

  get(id: string): Observable<CaseFile> {
    return this.http.get<CaseFile>(`/api/cases/${id}`);
  }
}
