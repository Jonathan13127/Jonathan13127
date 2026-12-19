import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AnswerInput,
  AnswerResult,
  CreateGameInput,
  Dashboard,
  Dossier,
  GameMode,
  GameView,
  HintResult,
  JoinGameInput,
} from '@enquetes/shared';

@Injectable({ providedIn: 'root' })
export class GamesService {
  private readonly http = inject(HttpClient);

  dashboard(): Observable<Dashboard> {
    return this.http.get<Dashboard>('/api/me/dashboard');
  }

  get(id: string): Observable<GameView> {
    return this.http.get<GameView>(`/api/games/${id}`);
  }

  create(caseId: string, mode: GameMode): Observable<GameView> {
    return this.http.post<GameView>('/api/games', { caseId, mode } satisfies CreateGameInput);
  }

  join(code: string): Observable<GameView> {
    return this.http.post<GameView>('/api/games/join', { code } satisfies JoinGameInput);
  }

  start(id: string): Observable<GameView> {
    return this.http.post<GameView>(`/api/games/${id}/start`, {});
  }

  abandon(id: string): Observable<GameView> {
    return this.http.post<GameView>(`/api/games/${id}/abandon`, {});
  }

  dossier(id: string): Observable<Dossier> {
    return this.http.get<Dossier>(`/api/games/${id}/dossier`);
  }

  hint(id: string, position: number): Observable<HintResult> {
    return this.http.get<HintResult>(`/api/games/${id}/steps/${position}/hint`);
  }

  answer(id: string, position: number, answer: string): Observable<AnswerResult> {
    return this.http.post<AnswerResult>(`/api/games/${id}/answer`, {
      position,
      answer,
    } satisfies AnswerInput);
  }
}
