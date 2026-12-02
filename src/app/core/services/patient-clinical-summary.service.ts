import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  CreateClinicalSummaryRequest,
  PatientClinicalSummary,
  UpdateClinicalSummaryRequest,
} from '../models/patient-clinical-summary.model';

@Injectable({ providedIn: 'root' })
export class PatientClinicalSummaryService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/patients`;

  list(patientId: number): Observable<PatientClinicalSummary[]> {
    return this.http.get<PatientClinicalSummary[]>(
      `${this.baseUrl}/${patientId}/clinical-summaries`,
    );
  }

  get(patientId: number, summaryId: number): Observable<PatientClinicalSummary> {
    return this.http.get<PatientClinicalSummary>(
      `${this.baseUrl}/${patientId}/clinical-summaries/${summaryId}`,
    );
  }

  create(
    patientId: number,
    request: CreateClinicalSummaryRequest,
  ): Observable<PatientClinicalSummary> {
    return this.http.post<PatientClinicalSummary>(
      `${this.baseUrl}/${patientId}/clinical-summaries`,
      request,
    );
  }

  update(
    patientId: number,
    summaryId: number,
    request: UpdateClinicalSummaryRequest,
  ): Observable<PatientClinicalSummary> {
    return this.http.put<PatientClinicalSummary>(
      `${this.baseUrl}/${patientId}/clinical-summaries/${summaryId}`,
      request,
    );
  }

  annul(
    patientId: number,
    summaryId: number,
    reason: string,
    expectedVersion?: number,
  ): Observable<void> {
    return this.http.delete<void>(
      `${this.baseUrl}/${patientId}/clinical-summaries/${summaryId}`,
      {
        body: expectedVersion === undefined ? { reason } : { reason, expectedVersion },
      },
    );
  }
}
