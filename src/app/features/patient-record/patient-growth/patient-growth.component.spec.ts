import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { PatientDetailDTO } from '../../../core/models/patient.model';
import { PatientGrowthResponse } from '../../../core/models/growth-chart.model';
import { clinicalFormFixture } from '../../../core/models/clinical-form.fixture';
import { ActivePatientService } from '../../../core/services/active-patient.service';
import { AuthService } from '../../../core/services/auth.service';
import { ClinicalContextService } from '../../../core/services/clinical-context.service';
import { PatientGrowthService } from '../../../core/services/patient-growth.service';
import { WorkspaceStore } from '../../../core/services/workspace.store';
import { PatientEncountersStore } from '../patient-encounters/patient-encounters.store';
import { PatientGrowthComponent } from './patient-growth.component';
import { PatientGrowthStore } from './patient-growth.store';

describe('PatientGrowthComponent (Preterm INTERGROWTH-21st isolation)', () => {
  let fixture: ComponentFixture<PatientGrowthComponent>;
  let activePatientSignal: ReturnType<typeof signal<PatientDetailDTO | null>>;
  let growthServiceMock: {
    getPatientGrowthCurves: ReturnType<typeof vi.fn>;
    savePerinatalProfile: ReturnType<typeof vi.fn>;
  };

  const basePatient: PatientDetailDTO = {
    ...clinicalFormFixture(),
    id: 101,
    version: 4,
    fullName: 'Lucía Prematura',
    birthDate: '2026-01-10',
    gender: 'FEMALE',
    personalHistory: {
      perinatalInfo: { gestationalAgeWeeks: 30, gestationalAgeDays: 2 },
      birthMeasurements: { weightKg: 1.35, heightCm: 39.5, headCircumferenceCm: 27.5 },
    },
  };

  const growthPayload: PatientGrowthResponse = {
    patientId: 101,
    birthDate: '2026-01-10',
    asOfDate: '2026-02-14',
    ageDays: 35,
    ageFormatted: '1 mes y 4 días',
    referenceSex: 'FEMALE',
    sexSource: 'SYSTEM_SEX',
    status: 'READY',
    observations: [
      {
        source: 'BIRTH',
        encounterId: null,
        date: '2026-01-10',
        ageDays: 0,
        ageFormatted: '0 días',
        measurementMode: 'RECUMBENT',
        weightKg: 1.35,
        heightCm: null,
        headCircumferenceCm: null,
      },
      {
        source: 'ENCOUNTER',
        encounterId: 88,
        date: '2026-02-14',
        ageDays: 35,
        ageFormatted: '1 mes y 4 días',
        measurementMode: 'RECUMBENT',
        weightKg: 2.1,
        heightCm: null,
        headCircumferenceCm: null,
      },
    ],
    charts: [
      {
        definition: {
          id: 'wfa06_girls',
          pdfNumber: 1,
          pdfPage: 1,
          indicator: 'WEIGHT',
          title: 'Peso para la edad · OMS',
          sex: 'FEMALE',
          ageMinMonths: 0,
          ageMaxMonths: 24,
          reference: 'WHO 2006',
          dataset: 'wfa06_girls',
          measurementMode: 'RECUMBENT',
          x: { variable: 'AGE', unit: 'meses', min: 0, max: 24, step: 1, minorStep: 1 },
          y: { variable: 'WEIGHT', unit: 'kg', min: 1, max: 16, step: 1, minorStep: 0.5 },
          percentiles: [3, 15, 50, 85, 97],
          source: 'https://www.who.int/',
        },
        curves: [
          { x: 0, values: [2.4, 2.8, 3.2, 3.7, 4.2] },
          { x: 24, values: [9.0, 10.2, 11.5, 13.0, 14.5] },
        ],
        provenance: {},
        applicable: true,
        points: [],
        omitted: 0,
      },
    ],
    perinatal: {
      gestationalAgeWeeks: 30,
      gestationalAgeDays: 2,
      totalGestationalDays: 212,
      isPreterm: true,
      postmenstrualWeeks: 35.2857,
      correctedAgeDays: -33,
    },
    pretermCharts: [
      {
        definition: {
          id: 'preterm_nbs_lt33_weight_girls',
          pdfNumber: 1,
          pdfPage: 0,
          indicator: 'WEIGHT',
          title: 'Peso al nacer · Niñas',
          sex: 'FEMALE',
          ageMinMonths: 24,
          ageMaxMonths: 33,
          reference: 'INTERGROWTH-21st',
          dataset: 'preterm_nbs_lt33_weight_girls',
          measurementMode: 'RECUMBENT',
          x: { variable: 'GESTATIONAL_AGE', unit: 'semanas', min: 24, max: 33, step: 1, minorStep: 1 },
          y: { variable: 'WEIGHT', unit: 'kg', min: 0, max: 3, step: 0.5, minorStep: 0.1 },
          percentiles: [3, 10, 50, 90, 97],
          source: 'https://www.sap.org.ar/',
        },
        curves: [
          { x: 24, values: [0.4, 0.48, 0.62, 0.78, 0.88] },
          { x: 33, values: [1.3, 1.48, 1.85, 2.25, 2.48] },
        ],
        provenance: {},
        applicable: true,
        points: [
          {
            source: 'BIRTH',
            encounterId: null,
            date: '2026-01-10',
            ageDays: 0,
            ageFormatted: '0 días',
            measurementMode: 'RECUMBENT',
            weightKg: 1.35,
            heightCm: null,
            headCircumferenceCm: null,
            x: 212 / 7,
            value: 1.35,
            evaluation: { zScore: 0.1, percentile: 53.98 },
          },
        ],
        omitted: 0,
      },
      {
        definition: {
          id: 'preterm_png_weight_girls',
          pdfNumber: 7,
          pdfPage: 0,
          indicator: 'WEIGHT',
          title: 'Peso para la edad (EPM) · Niñas',
          sex: 'FEMALE',
          ageMinMonths: 27,
          ageMaxMonths: 64,
          reference: 'INTERGROWTH-21st',
          dataset: 'preterm_png_weight_girls',
          measurementMode: 'RECUMBENT',
          x: { variable: 'POSTMENSTRUAL_AGE', unit: 'semanas', min: 27, max: 64, step: 4, minorStep: 1 },
          y: { variable: 'WEIGHT', unit: 'kg', min: 0, max: 11, step: 1, minorStep: 0.5 },
          percentiles: [3, 10, 50, 90, 97],
          source: 'https://www.sap.org.ar/',
        },
        curves: [
          { x: 27, values: [0.42, 0.49, 0.64, 0.82, 0.94] },
          { x: 37, values: [1.95, 2.2, 2.7, 3.2, 3.5] },
          { x: 64, values: [5.2, 5.7, 6.7, 7.9, 8.5] },
        ],
        provenance: {},
        applicable: true,
        points: [
          {
            source: 'ENCOUNTER',
            encounterId: 88,
            date: '2026-02-14',
            ageDays: 35,
            ageFormatted: '1 mes y 4 días',
            measurementMode: 'RECUMBENT',
            weightKg: 2.1,
            heightCm: null,
            headCircumferenceCm: null,
            x: 247 / 7,
            value: 2.1,
            evaluation: { zScore: 0.05, percentile: 51.99 },
          },
        ],
        omitted: 0,
      },
    ],
  };

  beforeEach(async () => {
    activePatientSignal = signal<PatientDetailDTO | null>(basePatient);
    growthServiceMock = {
      getPatientGrowthCurves: vi.fn(() => of(growthPayload)),
      savePerinatalProfile: vi.fn((_id, payload) =>
        of({
          ...basePatient,
          version: basePatient.version + 1,
          personalHistory: {
            perinatalInfo: {
              gestationalAgeWeeks: payload.gestationalAgeWeeks,
              gestationalAgeDays: payload.gestationalAgeDays ?? 0,
            },
          },
        }),
      ),
    };

    await TestBed.configureTestingModule({
      imports: [PatientGrowthComponent],
      providers: [
        PatientGrowthStore,
        {
          provide: ActivePatientService,
          useValue: {
            activePatient: activePatientSignal,
            patientId: () => activePatientSignal()?.id ?? null,
            setActivePatient: (p: PatientDetailDTO | null) => activePatientSignal.set(p),
          },
        },
        { provide: PatientGrowthService, useValue: growthServiceMock },
        { provide: AuthService, useValue: { currentUser: signal({ id: 'doc-1' }) } },
        { provide: ClinicalContextService, useValue: { id: signal(1) } },
        {
          provide: WorkspaceStore,
          useValue: { hasRecordTab: () => true, isModuleActive: () => true },
        },
        { provide: PatientEncountersStore, useValue: { encounters: signal([]) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PatientGrowthComponent);
    fixture.detectChanges();
  });

  it('keeps WHO separate from INTERGROWTH-21st Prematuros tab and splits birth size vs postnatal curves', () => {
    const comp = fixture.componentInstance;
    expect(comp.growth.referenceFamily()).toBe('GENERAL');
    expect(fixture.nativeElement.textContent).toContain('Peso para la edad · OMS');
    expect(fixture.nativeElement.textContent).not.toContain('Datos perinatales y curvas INTERGROWTH-21st');

    const buttons = [...fixture.nativeElement.querySelectorAll('.reference-options .growth-pill-btn')];
    const pretermBtn = buttons.find((el: Element) => el.textContent?.includes('Prematuros'));
    expect(pretermBtn).toBeTruthy();
    pretermBtn.click();
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Datos perinatales y curvas INTERGROWTH-21st');
    expect(text).toContain('30 sem + 2 días (30+2)');
    expect(text).toContain('Evaluación al nacer (Edad gestacional)');
    expect(text).toContain('Seguimiento posnatal longitudinal (27 a 64 sem EPM)');
    expect(text).toContain('Peso al nacer · Niñas');
    expect(text).toContain('Peso para la edad (EPM) · Niñas');
    expect(text).not.toContain('Peso para la edad · OMS');
    expect(comp.growth.pretermCategories().map((c) => c.title)).toEqual(['Peso']);
  });

  it('saves updated perinatal gestational age and birth measurements from the inline editor', () => {
    const comp = fixture.componentInstance;
    comp.growth.referenceFamily.set('PRETERM');
    fixture.detectChanges();

    const editBtn = fixture.nativeElement.querySelector('[data-testid="edit-perinatal-profile-btn"]');
    editBtn.click();
    fixture.detectChanges();

    comp.perinatalForm.patchValue({
      gestationalAgeWeeks: 31,
      gestationalAgeDays: 4,
      weightKg: 1.5,
    });
    comp.savePerinatalProfile();
    fixture.detectChanges();

    expect(growthServiceMock.savePerinatalProfile).toHaveBeenCalledWith(101, {
      expectedVersion: 4,
      gestationalAgeWeeks: 31,
      gestationalAgeDays: 4,
      weightKg: 1.5,
      heightCm: 39.5,
      headCircumferenceCm: 27.5,
    });
    expect(comp.editingPerinatal()).toBe(false);
    expect(activePatientSignal()?.version).toBe(5);
  });

  it('requires gestational age weeks before saving the perinatal profile', () => {
    const comp = fixture.componentInstance;
    comp.growth.referenceFamily.set('PRETERM');
    fixture.detectChanges();

    comp.openPerinatalEditor();
    comp.perinatalForm.patchValue({ gestationalAgeWeeks: null });
    comp.savePerinatalProfile();
    fixture.detectChanges();

    expect(growthServiceMock.savePerinatalProfile).not.toHaveBeenCalled();
    expect(comp.perinatalValidationError()).toContain('Ingresá las semanas de edad gestacional');
  });
});
