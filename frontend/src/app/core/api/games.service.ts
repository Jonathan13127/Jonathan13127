import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { GameMode, GameSession } from '../models';

@Injectable({ providedIn: 'root' })
export class GamesService {
  private readonly http = inject(HttpClient);

  mine(): Observable<GameSession[]> {
    return this.http.get<GameSession[]>('/api/games');
  }

  get(id: string): Observable<GameSession> {
    return this.http.get<GameSession>(`/api/games/${id}`);
  }

  create(caseId: string, mode: GameMode): Observable<GameSession> {
    return this.http.post<GameSession>('/api/games', { caseId, mode });
  }

  join(code: string): Observable<GameSession> {
    return this.http.post<GameSession>('/api/games/join', { code });
  }
}
