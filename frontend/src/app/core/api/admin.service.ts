import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { Role, User } from '../models';

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly http = inject(HttpClient);

  users(search?: string): Observable<User[]> {
    const params = search ? new HttpParams().set('search', search) : undefined;
    return this.http.get<User[]>('/api/admin/users', { params });
  }

  setRole(userId: string, role: Role): Observable<User> {
    return this.http.patch<User>(`/api/admin/users/${userId}/role`, { role });
  }

  setCaseEnabled(
    caseId: string,
    isEnabled: boolean,
  ): Observable<{ id: string; isEnabled: boolean }> {
    return this.http.patch<{ id: string; isEnabled: boolean }>(`/api/admin/cases/${caseId}`, {
      isEnabled,
    });
  }
}
