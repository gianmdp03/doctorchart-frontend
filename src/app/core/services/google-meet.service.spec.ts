import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { GoogleMeetService } from './google-meet.service';

describe('GoogleMeetService', () => {
  let service: GoogleMeetService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
    });
    service = TestBed.inject(GoogleMeetService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('fetches Google Meet connection status', async () => {
    const promise = firstValueFrom(service.getStatus());
    const req = http.expectOne(`${environment.apiUrl}/integrations/google`);
    expect(req.request.method).toBe('GET');
    req.flush({
      configured: true,
      connected: true,
      status: 'ACTIVE',
      email: 'dra.test@gmail.com',
      needsReauth: false,
    });
    const status = await promise;
    expect(status.connected).toBe(true);
    expect(status.email).toBe('dra.test@gmail.com');
  });

  it('starts and completes OAuth flow and supports disconnect and meeting retry', async () => {
    const startPromise = firstValueFrom(service.startOAuth('https://doctorchart.bycode.com.ar'));
    const startReq = http.expectOne(`${environment.apiUrl}/integrations/google/start`);
    expect(startReq.request.method).toBe('POST');
    expect(startReq.request.body).toEqual({ origin: 'https://doctorchart.bycode.com.ar' });
    startReq.flush({ authUrl: 'https://accounts.google.com/o/oauth2/v2/auth?state=abc' });
    expect((await startPromise).authUrl).toContain('accounts.google.com');

    const cbPromise = firstValueFrom(service.completeOAuth('code-1', 'state-1'));
    const cbReq = http.expectOne(`${environment.apiUrl}/integrations/google/callback`);
    expect(cbReq.request.method).toBe('POST');
    expect(cbReq.request.body).toEqual({ code: 'code-1', state: 'state-1' });
    cbReq.flush({ configured: true, connected: true, status: 'ACTIVE', email: 'dra.test@gmail.com', needsReauth: false });
    expect((await cbPromise).connected).toBe(true);

    const retryPromise = firstValueFrom(service.retryBookingMeeting('42'));
    const retryReq = http.expectOne(`${environment.apiUrl}/bookings/42/meeting/retry`);
    expect(retryReq.request.method).toBe('POST');
    retryReq.flush({ bookingId: '42', status: 'READY', meetingUrl: 'https://meet.google.com/abc-defg-hij' });
    expect((await retryPromise).meetingUrl).toBe('https://meet.google.com/abc-defg-hij');

    const disconnectPromise = firstValueFrom(service.disconnect());
    const delReq = http.expectOne(`${environment.apiUrl}/integrations/google`);
    expect(delReq.request.method).toBe('DELETE');
    delReq.flush({ configured: true, connected: false, status: 'DISCONNECTED', needsReauth: false });
    expect((await disconnectPromise).connected).toBe(false);
  });
});
