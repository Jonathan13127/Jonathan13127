import { HttpClient, HttpEvent, HttpEventType } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { concat, filter, map, Observable, switchMap } from 'rxjs';
import {
  Asset,
  CaseInput,
  CaseStatus,
  StepInput,
  StudioCase,
  StudioCaseDetail,
  StudioStep,
} from '../models';

interface UploadTicket {
  asset: Asset;
  uploadUrl: string;
  uploadHeaders: Record<string, string>;
}

/** Progression d'un envoi : pourcentage, puis le média confirmé. */
export type UploadEvent = { progress: number } | { asset: Asset };

@Injectable({ providedIn: 'root' })
export class StudioService {
  private readonly http = inject(HttpClient);

  list(): Observable<StudioCase[]> {
    return this.http.get<StudioCase[]>('/api/studio/cases');
  }

  get(id: string): Observable<StudioCaseDetail> {
    return this.http.get<StudioCaseDetail>(`/api/studio/cases/${id}`);
  }

  create(input: CaseInput): Observable<StudioCaseDetail> {
    return this.http.post<StudioCaseDetail>('/api/studio/cases', input);
  }

  update(id: string, input: Partial<CaseInput>): Observable<StudioCaseDetail> {
    return this.http.patch<StudioCaseDetail>(`/api/studio/cases/${id}`, input);
  }

  changeStatus(id: string, status: CaseStatus, comment?: string): Observable<StudioCaseDetail> {
    return this.http.post<StudioCaseDetail>(`/api/studio/cases/${id}/status`, {
      status,
      comment,
    });
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`/api/studio/cases/${id}`);
  }

  addStep(caseId: string, input: StepInput): Observable<StudioStep> {
    return this.http.post<StudioStep>(`/api/studio/cases/${caseId}/steps`, input);
  }

  updateStep(stepId: string, input: Partial<StepInput>): Observable<StudioStep> {
    return this.http.patch<StudioStep>(`/api/studio/steps/${stepId}`, input);
  }

  removeStep(stepId: string): Observable<void> {
    return this.http.delete<void>(`/api/studio/steps/${stepId}`);
  }

  reorderSteps(caseId: string, stepIds: string[]): Observable<StudioCaseDetail> {
    return this.http.put<StudioCaseDetail>(`/api/studio/cases/${caseId}/steps/order`, { stepIds });
  }

  updateAsset(
    assetId: string,
    input: { title?: string; stepId?: string | null },
  ): Observable<Asset> {
    return this.http.patch<Asset>(`/api/studio/assets/${assetId}`, input);
  }

  removeAsset(assetId: string): Observable<void> {
    return this.http.delete<void>(`/api/studio/assets/${assetId}`);
  }

  /**
   * Envoi en 3 temps : l'API réserve l'emplacement et signe une URL, le navigateur
   * envoie le fichier directement au stockage S3, puis l'API vérifie et valide.
   */
  upload(
    caseId: string,
    file: File,
    stepId: string | null,
    title?: string,
  ): Observable<UploadEvent> {
    return this.http
      .post<UploadTicket>(`/api/studio/cases/${caseId}/assets`, {
        fileName: file.name,
        mimeType: file.type,
        size: file.size,
        title: title || undefined,
        stepId: stepId ?? undefined,
      })
      .pipe(
        switchMap((ticket) =>
          concat(
            this.http
              .put(ticket.uploadUrl, file, {
                headers: ticket.uploadHeaders,
                reportProgress: true,
                observe: 'events',
              })
              .pipe(
                filter((e: HttpEvent<unknown>) => e.type === HttpEventType.UploadProgress),
                map((e) => ({
                  progress:
                    e.type === HttpEventType.UploadProgress && e.total ? e.loaded / e.total : 0,
                })),
              ),
            this.http
              .post<Asset>(`/api/studio/assets/${ticket.asset.id}/confirm`, {})
              .pipe(map((asset) => ({ asset }))),
          ),
        ),
      );
  }
}
