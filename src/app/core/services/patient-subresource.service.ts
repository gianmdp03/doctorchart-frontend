import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export abstract class PatientSubresourceService<TEntity, TCreate, TUpdate> {
  protected readonly http = inject(HttpClient);
  protected readonly baseUrl = `${environment.apiUrl}/patients`;
  protected abstract readonly resourcePath: string;

  private collectionUrl(patientId: number): string {
    return `${this.baseUrl}/${patientId}/${this.resourcePath}`;
  }

  private itemUrl(patientId: number, itemId: number): string {
    return `${this.collectionUrl(patientId)}/${itemId}`;
  }

  list(patientId: number): Observable<TEntity[]> {
    return this.http.get<TEntity[]>(this.collectionUrl(patientId));
  }

  get(patientId: number, itemId: number): Observable<TEntity> {
    return this.http.get<TEntity>(this.itemUrl(patientId, itemId));
  }

  create(patientId: number, request: TCreate): Observable<TEntity> {
    return this.http.post<TEntity>(this.collectionUrl(patientId), request);
  }

  update(patientId: number, itemId: number, request: TUpdate): Observable<TEntity> {
    return this.http.put<TEntity>(this.itemUrl(patientId, itemId), request);
  }

  annul(patientId: number, itemId: number, reason: string, expectedVersion?: number): Observable<void> {
    return this.http.delete<void>(this.itemUrl(patientId, itemId), {
      body: expectedVersion === undefined ? { reason } : { reason, expectedVersion },
    });
  }
}
