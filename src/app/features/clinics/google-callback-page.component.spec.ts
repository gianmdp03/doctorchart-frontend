import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../core/services/auth.service';
import { BrowserUiStorageService } from '../../core/services/browser-ui-storage.service';
import { GoogleMeetService } from '../../core/services/google-meet.service';
import { InteractionStatusService } from '../../core/services/interaction-status.service';
import { GoogleCallbackPageComponent } from './google-callback-page.component';

describe('GoogleCallbackPageComponent', () => {
  it('completes OAuth callback and navigates to /clinics', async () => {
    const completeOAuth = vi.fn(() =>
      of({
        configured: true,
        connected: true,
        status: 'ACTIVE' as const,
        email: 'dra.meet@gmail.com',
        needsReauth: false,
      }),
    );
    const notifySuccess = vi.fn();

    await TestBed.configureTestingModule({
      imports: [GoogleCallbackPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ code: 'auth-code', state: 'oauth-state' }) } },
        },
        { provide: GoogleMeetService, useValue: { completeOAuth, startOAuth: vi.fn() } },
        { provide: InteractionStatusService, useValue: { notifySuccess } },
      ],
    }).compileComponents();

    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const fixture = TestBed.createComponent(GoogleCallbackPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(completeOAuth).toHaveBeenCalledWith('auth-code', 'oauth-state');
    expect(notifySuccess).toHaveBeenCalledWith(expect.stringContaining('dra.meet@gmail.com'));
    expect(navSpy).toHaveBeenCalledWith(['/clinics'], { replaceUrl: true });
    expect(fixture.componentInstance.state()).toBe('success');
  });

  it('handles user cancellation from Google gracefully', async () => {
    await TestBed.configureTestingModule({
      imports: [GoogleCallbackPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ error: 'access_denied' }) } },
        },
        { provide: GoogleMeetService, useValue: { completeOAuth: vi.fn(), startOAuth: vi.fn() } },
        { provide: InteractionStatusService, useValue: { notifySuccess: vi.fn() } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(GoogleCallbackPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.componentInstance.state()).toBe('cancelled');
    expect(fixture.nativeElement.textContent).toContain('Vinculación cancelada');
  });

  it('shows recovery error when callback fails', async () => {
    await TestBed.configureTestingModule({
      imports: [GoogleCallbackPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ code: 'bad', state: 'expired' }) } },
        },
        {
          provide: GoogleMeetService,
          useValue: {
            completeOAuth: vi.fn(() => throwError(() => ({ error: { message: 'La sesión venció.' } }))),
            startOAuth: vi.fn(),
          },
        },
        { provide: InteractionStatusService, useValue: { notifySuccess: vi.fn() } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(GoogleCallbackPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.componentInstance.state()).toBe('error');
    expect(fixture.componentInstance.errorMessage()).toContain('sesión venció');
  });

  it('returns to the Turnos setup wizard step when OAuth was started from Configurar turnos', async () => {
    const completeOAuth = vi.fn(() =>
      of({
        configured: true,
        connected: true,
        status: 'ACTIVE' as const,
        email: 'dra.wizard@gmail.com',
        needsReauth: false,
      }),
    );
    const writeGoogleOAuthReturn = vi.fn();
    const readGoogleOAuthReturn = vi.fn(() => '/scheduling/setup?step=teleconsultation');

    await TestBed.configureTestingModule({
      imports: [GoogleCallbackPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ code: 'wizard-code', state: 'wizard-state' }) } },
        },
        { provide: AuthService, useValue: { currentUser: signal({ id: 'doc-1' }) } },
        { provide: BrowserUiStorageService, useValue: { readGoogleOAuthReturn, writeGoogleOAuthReturn } },
        { provide: GoogleMeetService, useValue: { completeOAuth, startOAuth: vi.fn() } },
        { provide: InteractionStatusService, useValue: { notifySuccess: vi.fn() } },
      ],
    }).compileComponents();

    const router = TestBed.inject(Router);
    const navByUrlSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const fixture = TestBed.createComponent(GoogleCallbackPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(writeGoogleOAuthReturn).toHaveBeenCalledWith('doc-1', null);
    expect(navByUrlSpy).toHaveBeenCalledWith(
      '/scheduling/setup?step=teleconsultation&google=connected',
      { replaceUrl: true },
    );
  });
});
