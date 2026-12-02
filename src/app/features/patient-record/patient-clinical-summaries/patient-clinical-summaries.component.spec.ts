import { PLATFORM_ID, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PatientRecordActionsService } from '../../../core/experience/patient-record-actions.service';
import { PatientClinicalSummary } from '../../../core/models/patient-clinical-summary.model';
import { clinicalFormFixture } from '../../../core/models/clinical-form.fixture';
import { PatientDetailDTO } from '../../../core/models/patient.model';
import { ActivePatientService } from '../../../core/services/active-patient.service';
import { AuthService } from '../../../core/services/auth.service';
import { ClinicalContextService } from '../../../core/services/clinical-context.service';
import { ClinicalDocumentPrintService } from '../../../core/services/clinical-document-print.service';
import { DoctorSignaturesService } from '../../../core/services/doctor-signatures.service';
import { DoctorSpecialtyService } from '../../../core/services/doctor-specialty.service';
import { InteractionStatusService } from '../../../core/services/interaction-status.service';
import { PatientClinicalSummaryService } from '../../../core/services/patient-clinical-summary.service';
import { UserClockService } from '../../../core/services/user-clock.service';
import { PatientClinicalSummariesComponent } from './patient-clinical-summaries.component';
import { PatientClinicalSummariesStore } from './patient-clinical-summaries.store';

describe('PatientClinicalSummariesComponent', () => {
  let fixture: ComponentFixture<PatientClinicalSummariesComponent>;
  let component: PatientClinicalSummariesComponent;
  let apiSpy: {
    list: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    annul: ReturnType<typeof vi.fn>;
  };
  let printSpy: { openPreview: ReturnType<typeof vi.fn> };
  const isPediatricsSignal = signal(true);

  const mockPatient: PatientDetailDTO = {
    ...clinicalFormFixture(),
    id: 42,
    specialtyContextId: 10,
    fullName: 'Juan Pérez',
    birthDate: '2011-07-14',
    nationalId: '50123456',
    insuranceInfo: {
      providerName: 'IOMA',
      affiliateNumber: '954967090500',
    },
    formValues: {
      gestationalAgeWeeks: 37,
      birthWeightGrams: 2900,
    },
  };

  const savedSummary: PatientClinicalSummary = {
    id: 7,
    patientId: 42,
    specialtyContextId: 10,
    authorUserId: 'doc-1',
    label: 'Obra social - Internación domiciliaria',
    documentTitle: 'Resumen de Historia Clínica',
    location: 'Olavarría',
    includePerinatal: true,
    diagnosisText: '- Cuadriparesia espástica',
    presentIllnessText: 'Seguimiento multidisciplinario.',
    treatmentText: '- Baclofeno 15 mg cada 8 hs',
    createdAt: '2026-11-20T10:00:00Z',
    updatedAt: '2026-11-25T15:00:00Z',
    version: 1,
  };

  beforeEach(async () => {
    isPediatricsSignal.set(true);
    apiSpy = {
      list: vi.fn().mockReturnValue(of([savedSummary])),
      create: vi.fn().mockImplementation((_pid, req) =>
        of({ ...savedSummary, ...req, id: 8, version: 0 }),
      ),
      update: vi.fn().mockImplementation((_pid, id, req) =>
        of({ ...savedSummary, ...req, id, version: req.expectedVersion + 1 }),
      ),
      annul: vi.fn().mockReturnValue(of(undefined)),
    };
    printSpy = { openPreview: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [PatientClinicalSummariesComponent],
      providers: [
        PatientClinicalSummariesStore,
        { provide: PatientClinicalSummaryService, useValue: apiSpy },
        { provide: ClinicalDocumentPrintService, useValue: printSpy },
        {
          provide: AuthService,
          useValue: { currentUser: signal({ id: 'doc-1' }) },
        },
        {
          provide: ClinicalContextService,
          useValue: { id: signal(10) },
        },
        {
          provide: ActivePatientService,
          useValue: {
            activePatient: signal(mockPatient),
            patientId: signal(42),
          },
        },
        {
          provide: DoctorSpecialtyService,
          useValue: { isPediatrics: isPediatricsSignal },
        },
        {
          provide: PatientRecordActionsService,
          useValue: { has: (a: string) => a === 'PRINT_DOCUMENT' },
        },
        {
          provide: DoctorSignaturesService,
          useValue: { selectedChoice: () => ({ mode: 'DEFAULT' }) },
        },
        {
          provide: InteractionStatusService,
          useValue: { notifySuccess: vi.fn() },
        },
        {
          provide: UserClockService,
          useValue: { day: signal('2026-12-01') },
        },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PatientClinicalSummariesComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('patientId', 42);
    fixture.detectChanges();
  });

  it('shows auto header info and perinatal toggle in pediatrics', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Juan Pérez');
    expect(text).toContain('IOMA · N° 954967090500');
    expect(text).toContain('01/12/2026');
    expect(text).toContain('Incluir antecedentes perinatológicos en el PDF');
    expect(component.label()).toBe('Obra social - Internación domiciliaria');
  });

  it('hides perinatal toggle outside pediatrics', () => {
    isPediatricsSignal.set(false);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).not.toContain('Incluir antecedentes perinatológicos en el PDF');
  });

  it('opens PDF preview directly when saved and unmodified, or updates first when dirty', () => {
    component.saveAndPrint();
    expect(apiSpy.update).not.toHaveBeenCalled();
    expect(printSpy.openPreview).toHaveBeenCalledWith({
      source: 'PATIENT_CLINICAL_SUMMARY',
      patientId: 42,
      id: 7,
      signatureChoice: { mode: 'DEFAULT' },
    });

    printSpy.openPreview.mockClear();
    component.treatmentText.set('- Omeprazol 40 mg/día');
    component.saveAndPrint();
    expect(apiSpy.update).toHaveBeenCalledOnce();
    expect(printSpy.openPreview).toHaveBeenCalledOnce();
  });

  it('supports creating an additional summary for a different situation', () => {
    component.startNewSummary();
    fixture.detectChanges();
    component.label.set('Certificado escolar');
    component.diagnosisText.set('Apto físico escolar');
    component.save();
    expect(apiSpy.create).toHaveBeenCalledOnce();
    expect(component.store.summaries().length).toBe(2);
  });
});
