import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { PublicUser, Role, SetRoleInput } from '@enquetes/shared';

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
}
