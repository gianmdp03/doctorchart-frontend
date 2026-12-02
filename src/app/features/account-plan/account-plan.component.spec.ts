import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/services/auth.service';
import { AccountPlanComponent } from './account-plan.component';

describe('Mi plan', () => {
  const base = new URL('/api/billing/', environment.apiUrl).href;
  const receipt = { amount: 8421.50, currency: 'ARS', tier: 'BASIC', days: 30,
    paidAt: '2026-11-14T15:00:00Z', upgrade: false };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AccountPlanComponent],
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: AuthService, useValue: {
          currentUser: () => ({ id: 'owner' }), getAccessToken: () => 'fixture',
          doctorchartModule: () => ({ tier: 'BASIC', active: true, notExpired: true, expires_at: '2026-12-14T15:00:00Z' }),
          doctorchartPlanTier: () => 'BASIC', daysRemaining: () => 15,
        } },
      ],
    });
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('shows what the customer actually paid and only links to eligible changes', async () => {
    const fixture = TestBed.createComponent(AccountPlanComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const payment = http.expectOne(base + 'account/doctorchart/payment');
    expect(payment.request.headers.get('Authorization')).toBe('Bearer fixture');
    payment.flush(receipt);
    http.expectOne(base + 'plans/contextual').flush([
      { id: 1, module: 'doctorchart', tier: 'BASIC', days: 30, price: 10000, action: 'RENEW' },
      { id: 2, module: 'doctorchart', tier: 'PRO', days: 30, price: 17000, action: 'UPGRADE' },
      { id: 3, module: 'doctorchart', tier: 'UNLIMITED', days: 30, price: 22000, action: 'LOCKED' },
    ]);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[aria-busy="true"]')).toBeNull();
    });
    const screen: HTMLElement = fixture.nativeElement;
    expect(screen.textContent).toContain('15 días');
    expect(screen.textContent).toContain('14/12/2026');
    expect(screen.textContent).toContain('8.421,50');
    expect(screen.textContent).not.toContain('Ilimitado');
    expect(screen.querySelector('a[href*="planId=2"]')?.textContent).toContain('Pasarme a Pro');
  });

  it('keeps the plan visible and distinguishes a missing payment from a catalog outage', async () => {
    const fixture = TestBed.createComponent(AccountPlanComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(base + 'account/doctorchart/payment').flush(null);
    http.expectOne(base + 'plans/contextual').flush({}, { status: 503, statusText: 'Unavailable' });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[aria-busy="true"]')).toBeNull();
    });
    expect(fixture.nativeElement.textContent).toContain('15 días');
    expect(fixture.nativeElement.textContent).toContain('Todavía no hay un pago acreditado');
    expect(fixture.nativeElement.textContent).toContain('no pudimos mostrar las opciones');
  });
});
