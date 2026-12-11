import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { environment } from '../../../environments/environment';

export type GoogleConnectionState = 'ACTIVE' | 'NEEDS_REAUTH' | 'DISCONNECTED';
export type BookingMeetingStatus = 'PENDING' | 'READY' | 'FAILED' | 'CANCELLED';

export interface GoogleMeetStatus {
  configured: boolean;
  connected: boolean;
  status: GoogleConnectionState;
  email?: string;
  connectedAt?: string;
  needsReauth: boolean;
  lastError?: string;
}

export interface BookingMeeting {
  bookingId?: string;
  provider?: string;
  status: BookingMeetingStatus;
  meetingUrl?: string;
  meetingCode?: string;
  lastError?: string;
}

export const DISCONNECTED_GOOGLE_MEET_STATUS: GoogleMeetStatus = {
  configured: false,
  connected: false,
  status: 'DISCONNECTED',
  needsReauth: false,
};

@Injectable({
  providedIn: 'root',
})
export class GoogleMeetService {
  private readonly http = inject(HttpClient, { optional: true });
  private readonly baseUrl = `${environment.apiUrl}/integrations/google`;

  getStatus(): Observable<GoogleMeetStatus> {
    if (!this.http) return of(DISCONNECTED_GOOGLE_MEET_STATUS);
    return this.http.get<GoogleMeetStatus>(this.baseUrl);
  }

  startOAuth(origin?: string): Observable<{ authUrl: string }> {
    const resolvedOrigin = origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
    return this.requireHttp().post<{ authUrl: string }>(`${this.baseUrl}/start`, {
      origin: resolvedOrigin,
    });
  }

  completeOAuth(code: string, state: string): Observable<GoogleMeetStatus> {
    return this.requireHttp().post<GoogleMeetStatus>(`${this.baseUrl}/callback`, {
      code,
      state,
    });
  }

  disconnect(): Observable<GoogleMeetStatus> {
    return this.requireHttp().delete<GoogleMeetStatus>(this.baseUrl);
  }

  retryBookingMeeting(bookingId: string): Observable<BookingMeeting> {
    return this.requireHttp().post<BookingMeeting>(
      `${environment.apiUrl}/bookings/${encodeURIComponent(bookingId)}/meeting/retry`,
      {},
    );
  }

  private requireHttp(): HttpClient {
    if (!this.http) {
      throw new Error('HttpClient is required for Google Meet integration.');
    }
    return this.http;
  }
}
