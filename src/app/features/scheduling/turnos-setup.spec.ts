import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../core/services/auth.service';
import { BrowserUiStorageService } from '../../core/services/browser-ui-storage.service';
import {
  DISCONNECTED_GOOGLE_MEET_STATUS,
  GoogleMeetService,
  GoogleMeetStatus,
} from '../../core/services/google-meet.service';
import { InteractionStatusService } from '../../core/services/interaction-status.service';
import { WorkspaceStore } from '../../core/services/workspace.store';
import { Publication } from '../appointments/appointments.models';
import { AppointmentsService } from '../appointments/appointments.service';
import { Clinic, ClinicCapabilities, TeleconsultationSetting } from '../clinics/clinics.models';
import { ClinicsService } from '../clinics/clinics.service';
import { ClinicSchedule } from '../schedules/schedules.models';
import { SchedulesService } from '../schedules/schedules.service';
import { StaffAccess } from '../staff/staff.service';
import { TurnosReadinessBannerComponent } from './turnos-readiness-banner.component';
import {
  TurnosOperationalInput,
  evaluateTurnosReadiness,
  parseTurnosSetupProgress,
} from './turnos-setup.models';
import { TurnosSetupService } from './turnos-setup.service';
import {
  TurnosSetupWizardComponent,
  turnosSetupCanDeactivateGuard,
} from './turnos-setup-wizard.component';
import { sanitizeTurnosReturnUrl } from './turnos-nav.service';

const VERIFIED_CAPS: ClinicCapabilities = {
  entitlements: {
    status: 'VERIFIED',
    revision: 'rev-1',
    validUntil: new Date(Date.now() + 3_600_000).toISOString(),
    clinicManagement: true,
    max_clinics: 5,
  },
  usage: { counted: 1 },
  actions: {
    create: true,
    edit: true,
    activate: true,
    deactivate: true,
    archive: true,
    restore: true,
  },
  reason: null,
};

const IN_PERSON_CLINIC: Clinic = {
  id: '10',
  name: 'Consultorio Belgrano',
  modality: 'IN_PERSON',
  country: 'Argentina',
  province: 'CABA',
  city: 'Buenos Aires',
  address: 'Av. Cabildo 2150',
  timezone: 'America/Argentina/Buenos_Aires',
  status: 'ACTIVE',
  version: '1',
  specialtyContextIds: ['101'],
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

const VIRTUAL_CLINIC: Clinic = {
  ...IN_PERSON_CLINIC,
  id: '20',
  name: 'Teleconsulta',
  modality: 'TELECONSULTATION',
  address: '',
  country: '',
  province: '',
  city: '',
};

const VALID_SCHEDULE = (clinicId: string): ClinicSchedule => ({
  clinicId,
  version: '1',
  configured: true,
  slotMinutes: 30,
  minNoticeMinutes: 60,
  maxAdvanceDays: 30,
  weekly: [
    { weekday: 1, ranges: [{ start: '09:00', end: '12:00', specialtyContextId: '101', slotMinutes: 30 }] },
  ],
  exceptions: [],
});

const EMPTY_SCHEDULE = (clinicId: string): ClinicSchedule => ({
  clinicId,
  version: '0',
  configured: false,
  slotMinutes: null,
  minNoticeMinutes: 0,
  maxAdvanceDays: 30,
  weekly: [],
  exceptions: [],
});

const PUBLISHED_ONLINE: Publication = {
  version: '2',
  publicId: 'dra-gomez',
  name: 'Dra. Gómez',
  description: 'Atención clínica',
  published: true,
  specialtyContextIds: ['101'],
  clinics: [{ clinicId: '10', enabled: true, address: 'Av. Cabildo 2150' }],
  questions: [],
};

const GOOGLE_CONNECTED: GoogleMeetStatus = {
  configured: true,
  connected: true,
  status: 'ACTIVE',
  email: 'dra@gmail.com',
  needsReauth: false,
};

const GOOGLE_NEEDS_REAUTH: GoogleMeetStatus = {
  configured: true,
  connected: false,
  status: 'NEEDS_REAUTH',
  email: 'dra@gmail.com',
  needsReauth: true,
};

function baseInput(overrides: Partial<TurnosOperationalInput> = {}): TurnosOperationalInput {
  return {
    clinics: [],
    capabilities: VERIFIED_CAPS,
    teleconsultations: [],
    googleMeetStatus: DISCONNECTED_GOOGLE_MEET_STATUS,
    googleMeetLoaded: true,
    schedulesByClinic: new Map(),
    publication: null,
    secretaries: [],
    secretariesCanManage: true,
    readySpecialties: [{ id: '101', name: 'Pediatría' }],
    isBasicPlan: false,
    featureFlags: {
      calendarEnabled: true,
      schedulesEnabled: true,
      publicAppointmentsEnabled: true,
      staffEnabled: true,
    },
    progress: null,
    ...overrides,
  };
}

describe('evaluateTurnosReadiness domain scenarios', () => {
  it('detects a brand-new doctor with no clinics, no schedules, and no publication', () => {
    const result = evaluateTurnosReadiness(baseInput());
    expect(result.mode).toBe('first_time');
    expect(result.initialSetupCompleted).toBe(false);
    expect(result.canManageManualAgenda).toBe(false);
    expect(result.onlineBookingReadiness).toBe('not_configured');
    expect(result.recommendedResumeStep).toBe('modalities');
    expect(result.progressPercent).toBe(0);
  });

  it('guides a doctor with 1 active clinic and no schedules directly to schedules', () => {
    const result = evaluateTurnosReadiness(
      baseInput({
        clinics: [IN_PERSON_CLINIC],
        schedulesByClinic: new Map([['10', EMPTY_SCHEDULE('10')]]),
      }),
    );
    expect(result.mode).toBe('resume_partial');
    expect(result.hasOperationalModality).toBe(true);
    expect(result.hasConfiguredSchedule).toBe(false);
    expect(result.recommendedResumeStep).toBe('schedules');
    expect(result.initialSetupCompleted).toBe(false);
  });

  it('requires online booking publication before marking initial setup complete', () => {
    const result = evaluateTurnosReadiness(
      baseInput({
        clinics: [IN_PERSON_CLINIC],
        schedulesByClinic: new Map([['10', VALID_SCHEDULE('10')]]),
        publication: { ...PUBLISHED_ONLINE, version: '0', published: false },
      }),
    );
    expect(result.canManageManualAgenda).toBe(true);
    expect(result.onlineBookingReadiness).toBe('not_configured');
    expect(result.initialSetupCompleted).toBe(false);
    expect(result.recommendedResumeStep).toBe('publication');
  });

  it('respects a voluntarily paused publication and flags it truthfully without marking setup complete', () => {
    const result = evaluateTurnosReadiness(
      baseInput({
        clinics: [IN_PERSON_CLINIC],
        schedulesByClinic: new Map([['10', VALID_SCHEDULE('10')]]),
        publication: { ...PUBLISHED_ONLINE, version: '3', published: false },
      }),
    );
    expect(result.onlineBookingReadiness).toBe('paused_by_user');
    expect(result.initialSetupCompleted).toBe(false);
    expect(result.warnings.some(w => w.id === 'publication-paused')).toBe(true);
  });

  it('flags a published profile whose enabled clinic has no schedules as published_invalid', () => {
    const result = evaluateTurnosReadiness(
      baseInput({
        clinics: [IN_PERSON_CLINIC],
        schedulesByClinic: new Map([['10', EMPTY_SCHEDULE('10')]]),
        publication: PUBLISHED_ONLINE,
      }),
    );
    expect(result.onlineBookingReadiness).toBe('published_invalid');
    expect(result.initialSetupCompleted).toBe(false);
  });

  it('recognizes a doctor already configured before the wizard as reconfigure mode (100%) without penalizing optional steps', () => {
    const result = evaluateTurnosReadiness(
      baseInput({
        clinics: [IN_PERSON_CLINIC],
        schedulesByClinic: new Map([['10', VALID_SCHEDULE('10')]]),
        publication: PUBLISHED_ONLINE,
        progress: null,
      }),
    );
    expect(result.mode).toBe('reconfigure');
    expect(result.initialSetupCompleted).toBe(true);
    expect(result.progressPercent).toBe(100);
    expect(result.steps.find(s => s.key === 'teleconsultation')?.status).toBe('optional_unconfigured');
    expect(result.steps.find(s => s.key === 'secretaries')?.status).toBe('optional_unconfigured');
  });

  it('supports teleconsultation-only doctors without requiring any in-person clinic', () => {
    const tele: TeleconsultationSetting[] = [
      { specialtyContextId: '101', specialty: 'Pediatría', clinicId: '20', enabled: true },
    ];
    const pubTele: Publication = {
      ...PUBLISHED_ONLINE,
      clinics: [{ clinicId: '20', enabled: true, address: '' }],
    };
    const result = evaluateTurnosReadiness(
      baseInput({
        clinics: [VIRTUAL_CLINIC],
        teleconsultations: tele,
        googleMeetStatus: GOOGLE_CONNECTED,
        schedulesByClinic: new Map([['20', VALID_SCHEDULE('20')]]),
        publication: pubTele,
        progress: {
          lastStep: 'summary',
          visitedSteps: ['welcome', 'modalities', 'teleconsultation', 'schedules', 'publication', 'summary'],
          wantsInPerson: false,
          wantsTeleconsultation: true,
          skippedSteps: [],
          updatedAt: new Date().toISOString(),
        },
      }),
    );
    expect(result.hasInPersonOperational).toBe(false);
    expect(result.hasTeleconsultationOperational).toBe(true);
    expect(result.hasOperationalModality).toBe(true);
    expect(result.initialSetupCompleted).toBe(true);
  });

  it('blocks completion when teleconsultation is enabled but Google Meet needs reauthorization', () => {
    const tele: TeleconsultationSetting[] = [
      { specialtyContextId: '101', specialty: 'Pediatría', clinicId: '20', enabled: true },
    ];
    const result = evaluateTurnosReadiness(
      baseInput({
        clinics: [IN_PERSON_CLINIC, VIRTUAL_CLINIC],
        teleconsultations: tele,
        googleMeetStatus: GOOGLE_NEEDS_REAUTH,
        schedulesByClinic: new Map([
          ['10', VALID_SCHEDULE('10')],
          ['20', VALID_SCHEDULE('20')],
        ]),
        publication: PUBLISHED_ONLINE,
      }),
    );
    expect(result.teleconsultationNeedsGoogle).toBe(true);
    expect(result.initialSetupCompleted).toBe(false);
    expect(result.warnings.some(w => w.id === 'google-meet-missing')).toBe(true);
  });

  it('respects BASIC plan restrictions and never marks online booking as operational', () => {
    const result = evaluateTurnosReadiness(
      baseInput({
        clinics: [IN_PERSON_CLINIC],
        schedulesByClinic: new Map([['10', VALID_SCHEDULE('10')]]),
        isBasicPlan: true,
      }),
    );
    expect(result.onlineBookingAvailable).toBe(false);
    expect(result.onlineBookingReadiness).toBe('unavailable_in_plan');
    expect(result.canManageManualAgenda).toBe(false);
    expect(result.steps.find(s => s.key === 'publication')?.status).toBe('unavailable');
    expect(result.steps.find(s => s.key === 'teleconsultation')?.status).toBe('unavailable');
    expect(result.steps.find(s => s.key === 'secretaries')?.status).toBe('unavailable');
  });

  it('shows pending secretary invitations as informational without blocking setup completion', () => {
    const pendingSecretary: StaffAccess = {
      id: 's1',
      name: 'Camila',
      email: 'camila@ejemplo.com',
      phone: '',
      version: '1',
      active: true,
      activated: false,
      permissions: ['view'],
      clinicIds: ['10'],
    };
    const result = evaluateTurnosReadiness(
      baseInput({
        clinics: [IN_PERSON_CLINIC],
        schedulesByClinic: new Map([['10', VALID_SCHEDULE('10')]]),
        publication: PUBLISHED_ONLINE,
        secretaries: [pendingSecretary],
      }),
    );
    expect(result.initialSetupCompleted).toBe(true);
    expect(result.pendingSecretariesCount).toBe(1);
    expect(result.warnings.find(w => w.id === 'pending-secretaries')?.severity).toBe('info');
  });

  it('sanitizes /scheduling/setup return URLs and safely ignores malformed local progress JSON', () => {
    expect(sanitizeTurnosReturnUrl('/scheduling/setup?step=teleconsultation')).toBe(
      '/scheduling/setup?step=teleconsultation',
    );
    expect(parseTurnosSetupProgress('{broken')).toBeNull();
    expect(parseTurnosSetupProgress(JSON.stringify({ lastStep: 'schedules', visitedSteps: ['welcome', 'invalid'] }))).toMatchObject({
      lastStep: 'schedules',
      visitedSteps: ['welcome'],
    });
  });
});

describe('TurnosSetupWizardComponent & TurnosReadinessBannerComponent', () => {
  function setupModule(options: {
    clinics?: Clinic[];
    publication?: Publication;
    schedule?: ClinicSchedule;
    queryParams?: Record<string, string>;
  }) {
    const clinics = options.clinics ?? [];
    const publication = options.publication ?? {
      version: '0',
      name: '',
      description: '',
      published: false,
      specialtyContextIds: [],
      clinics: [],
      questions: [],
    };
    const createClinic = vi.fn();
    const updateClinic = vi.fn();
    const savePublication = vi.fn();
    const setTeleconsultation = vi.fn();
    const storageMap = new Map<string, string>();

    TestBed.configureTestingModule({
      imports: [TurnosSetupWizardComponent, TurnosReadinessBannerComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap(options.queryParams ?? {}) },
            paramMap: of(convertToParamMap({})),
          },
        },
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({ id: 'doc-1', user_metadata: { full_name: 'Dra. Gómez' } }),
            doctorchartPlanTier: signal('PRO'),
          },
        },
        {
          provide: WorkspaceStore,
          useValue: {
            contexts: signal([{ id: 101, ready: true, specialty: { name: 'Pediatría' } }]),
            loadContexts: async () => [{ id: 101, ready: true, specialty: { name: 'Pediatría' } }],
            clinicsEnabled: signal(true),
          },
        },
        {
          provide: ClinicsService,
          useValue: {
            getCapabilities: () => of(VERIFIED_CAPS),
            listClinics: () => of({ items: clinics, page: 0, size: 100, totalElements: clinics.length }),
            listTeleconsultations: () => of([]),
            createClinic,
            updateClinic,
            setTeleconsultation,
          },
        },
        {
          provide: SchedulesService,
          useValue: {
            get: (id: string) => of(options.schedule ?? EMPTY_SCHEDULE(id)),
          },
        },
        {
          provide: AppointmentsService,
          useValue: {
            publication: () => of(publication),
            savePublication,
            profile: () => of({ id: 'dra-gomez', name: 'Dra. Gómez', clinics: [], form: { version: '1', questions: [] } }),
          },
        },
        {
          provide: GoogleMeetService,
          useValue: {
            getStatus: () => of(GOOGLE_CONNECTED),
            startOAuth: vi.fn(),
            disconnect: vi.fn(),
          },
        },
        {
          provide: InteractionStatusService,
          useValue: { notifySuccess: vi.fn() },
        },
        {
          provide: BrowserUiStorageService,
          useValue: {
            readTurnosSetupProgress: (o: string, w: string) => storageMap.get(`${o}:${w}`) ?? null,
            writeTurnosSetupProgress: (o: string, w: string, v: string | null) => {
              if (v === null) storageMap.delete(`${o}:${w}`);
              else storageMap.set(`${o}:${w}`, v);
              return true;
            },
            readGoogleOAuthReturn: () => null,
            writeGoogleOAuthReturn: vi.fn(() => true),
            readScheduleDraft: () => null,
            writeScheduleDraft: () => true,
          },
        },
      ],
    });

    return { createClinic, updateClinic, savePublication, setTeleconsultation };
  }

  it('navigates across steps in reconfiguration mode without triggering any backend mutation', async () => {
    const spies = setupModule({
      clinics: [IN_PERSON_CLINIC],
      schedule: VALID_SCHEDULE('10'),
      publication: PUBLISHED_ONLINE,
    });
    await TestBed.compileComponents();

    const fixture = TestBed.createComponent(TurnosSetupWizardComponent);
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.initialStepResolved()).toBe(true));
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    expect(comp.readiness().mode).toBe('reconfigure');
    expect(comp.currentStep()).toBe('welcome');

    comp.goToStep('modalities');
    comp.goToStep('teleconsultation');
    comp.goToStep('weekly-review');
    comp.goToStep('summary');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="wizard-completion-success"]')).not.toBeNull();
    expect(spies.createClinic).not.toHaveBeenCalled();
    expect(spies.updateClinic).not.toHaveBeenCalled();
    expect(spies.savePublication).not.toHaveBeenCalled();
    expect(spies.setTeleconsultation).not.toHaveBeenCalled();
  });

  it('shows incomplete state truthfully on Summary when online booking is not published yet', async () => {
    setupModule({
      clinics: [IN_PERSON_CLINIC],
      schedule: VALID_SCHEDULE('10'),
      publication: { ...PUBLISHED_ONLINE, version: '0', published: false },
      queryParams: { step: 'summary' },
    });
    await TestBed.compileComponents();

    const fixture = TestBed.createComponent(TurnosSetupWizardComponent);
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.initialStepResolved()).toBe(true));
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="wizard-completion-incomplete"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="wizard-completion-success"]')).toBeNull();
    expect(el.textContent).toContain('todavía no publicaste tus reservas online');
  });

  it('surfaces OAuth cancelled outcome on teleconsultation step and protects unsaved changes on route leave', async () => {
    setupModule({
      clinics: [IN_PERSON_CLINIC],
      schedule: VALID_SCHEDULE('10'),
      queryParams: { step: 'teleconsultation', google: 'cancelled' },
    });
    await TestBed.compileComponents();

    const fixture = TestBed.createComponent(TurnosSetupWizardComponent);
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.initialStepResolved()).toBe(true));
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    expect(comp.currentStep()).toBe('teleconsultation');
    expect(comp.googleOAuthNotice()?.tone).toBe('warning');

    // Clean state allows deactivation without confirmation
    expect(turnosSetupCanDeactivateGuard(comp, {} as never, {} as never, {} as never)).toBe(true);

    // Dirty embedded publication prompts before leaving
    comp.goToStep('publication');
    comp.publicationDirty.set(true);
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    expect(turnosSetupCanDeactivateGuard(comp, {} as never, {} as never, {} as never)).toBe(false);
    expect(confirmSpy).toHaveBeenCalledOnce();
    confirmSpy.mockRestore();
  });

  it('shows TurnosReadinessBanner when setup is incomplete and hides it once configured', async () => {
    setupModule({
      clinics: [IN_PERSON_CLINIC],
      schedule: VALID_SCHEDULE('10'),
      publication: { ...PUBLISHED_ONLINE, version: '0', published: false },
    });
    await TestBed.compileComponents();

    const bannerFixture = TestBed.createComponent(TurnosReadinessBannerComponent);
    bannerFixture.componentRef.setInput('context', 'calendar');
    bannerFixture.detectChanges();
    await vi.waitFor(() => expect(TestBed.inject(TurnosSetupService).loaded()).toBe(true));
    bannerFixture.detectChanges();

    expect(bannerFixture.nativeElement.querySelector('[data-testid="turnos-readiness-partial_publication"]')).not.toBeNull();

    // Once published, banner disappears cleanly
    TestBed.inject(TurnosSetupService).applyPublicationUpdate(PUBLISHED_ONLINE);
    bannerFixture.detectChanges();
    expect(bannerFixture.nativeElement.querySelector('[data-testid="readiness-setup-cta"]')).toBeNull();
  });
});
