import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  CaseSettingsInput,
  PublicUser,
  Role,
  SetRoleInput,
  StudioCaseDetail,
} from '@enquetes/shared';

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly http = inject(HttpClient);

  users(search?: string): Observable<PublicUser[]> {
    const params = search ? new HttpParams().set('search', search) : undefined;
    return this.http.get<PublicUser[]>('/api/admin/users', { params });
  }

  setRole(userId: string, role: Role): Observable<PublicUser> {
    return this.http.patch<PublicUser>(`/api/admin/users/${userId}/role`, {
      role,
    } satisfies SetRoleInput);
  }

  /** Réglages d'une enquête (coop…), quel que soit son statut. */
  caseSettings(caseId: string, settings: CaseSettingsInput): Observable<StudioCaseDetail> {
    return this.http.patch<StudioCaseDetail>(`/api/admin/cases/${caseId}/settings`, settings);
  }
}
