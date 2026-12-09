import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { AuthService } from '../services/auth.service';
import { planExpiryInterceptor } from './plan-expiry.interceptor';

describe('planExpiryInterceptor', () => {
  it('refreshes the plan when DoctorChart API responds with 403 DOCTORCHART_PLAN_REQUIRED', () => {
    const auth = { refreshPlan: vi.fn().mockResolvedValue(undefined) };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([planExpiryInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: auth },
      ],
    });
    const http = TestBed.inject(HttpClient);
    const controller = TestBed.inject(HttpTestingController);
    const base = environment.apiUrl.replace(/\/$/, '');

    http.get(`${base}/patients`).subscribe({ error: () => undefined });
    controller.expectOne(`${base}/patients`).flush(
      { code: 'DOCTORCHART_PLAN_REQUIRED', message: 'Tu acceso a DoctorChart no está vigente.' },
      { status: 403, statusText: 'Forbidden' },
    );

    expect(auth.refreshPlan).toHaveBeenCalledOnce();
    controller.verify();
  });

  it('ignores non-plan 403 responses and external URLs', () => {
    const auth = { refreshPlan: vi.fn().mockResolvedValue(undefined) };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([planExpiryInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: auth },
      ],
    });
    const http = TestBed.inject(HttpClient);
    const controller = TestBed.inject(HttpTestingController);
    const base = environment.apiUrl.replace(/\/$/, '');

    http.get(`${base}/patients`).subscribe({ error: () => undefined });
    controller.expectOne(`${base}/patients`).flush(
      { code: 'FORBIDDEN', message: 'Acceso denegado.' },
      { status: 403, statusText: 'Forbidden' },
    );

    http.get('https://external.example.test/data').subscribe({ error: () => undefined });
    controller.expectOne('https://external.example.test/data').flush(
      { code: 'DOCTORCHART_PLAN_REQUIRED' },
      { status: 403, statusText: 'Forbidden' },
    );

    expect(auth.refreshPlan).not.toHaveBeenCalled();
    controller.verify();
  });
});
