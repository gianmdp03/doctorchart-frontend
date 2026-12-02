import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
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

describe('PatientGrowthComponent (Preterm INTERGROWTH-21st isolation & categories)', () => {
  let fixture: ComponentFixture<PatientGrowthComponent>;
  let activePatientSignal: ReturnType<typeof signal<PatientDetailDTO | null>>;
  let routerMock: { navigate: ReturnType<typeof vi.fn> };
  let growthServiceMock: {
    getPatientGrowthCurves: ReturnType<typeof vi.fn>;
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
        heightCm: 39.5,
        headCircumferenceCm: 27.5,
      },
      {
        source: 'ENCOUNTER',
        encounterId: 88,
        date: '2026-02-14',
        ageDays: 35,
        ageFormatted: '1 mes y 4 días',
        measurementMode: 'RECUMBENT',
        weightKg: 2.1,
        heightCm: 43.2,
        headCircumferenceCm: 30.4,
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
            heightCm: 39.5,
            headCircumferenceCm: 27.5,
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
            heightCm: 43.2,
            headCircumferenceCm: 30.4,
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
    routerMock = { navigate: vi.fn(() => Promise.resolve(true)) };
    growthServiceMock = {
      getPatientGrowthCurves: vi.fn(() => of(growthPayload)),
    };

    await TestBed.configureTestingModule({
      imports: [PatientGrowthComponent],
      providers: [
        PatientGrowthStore,
        { provide: Router, useValue: routerMock },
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
          useValue: {
            hasRecordTab: () => true,
            isModuleActive: () => true,
            hasRecordAction: () => true,
          },
        },
        { provide: PatientEncountersStore, useValue: { encounters: signal([]) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PatientGrowthComponent);
    fixture.detectChanges();
  });

  it('switches cleanly between Al nacer and Seguimiento categories without asking perinatal inputs again', () => {
    const comp = fixture.componentInstance;
    expect(comp.growth.referenceFamily()).toBe('GENERAL');
    expect(fixture.nativeElement.textContent).toContain('Peso para la edad · OMS');

    const buttons = [...fixture.nativeElement.querySelectorAll('.reference-options .growth-pill-btn')];
    const pretermBtn = buttons.find((el: Element) => el.textContent?.includes('Prematuros')) as HTMLButtonElement;
    expect(pretermBtn).toBeTruthy();
    pretermBtn.click();
    fixture.detectChanges();

    // No duplicate perinatal inputs inside Evolución y Curvas
    expect(fixture.nativeElement.querySelector('form')).toBeNull();

    let text = fixture.nativeElement.textContent as string;
    expect(text).toContain('30 sem + 2 días (30+2)');
    expect(text).toContain('Prematuro (<37 sem y menor de 2 años)');
    expect(text).toContain('1350 g');
    expect(text).toContain('menor de 2 años');
    expect(text).toContain('menor a 37 semanas');

    // Default category: Al nacer
    expect(comp.pretermStage()).toBe('BIRTH');
    expect(text).toContain('Peso al nacer · Niñas');
    expect(text).not.toContain('Peso para la edad (EPM) · Niñas');
    expect(comp.growth.pretermCategories().map((c) => c.title)).toEqual(['Peso']);

    // Switch to Seguimiento category
    const followUpBtn = fixture.nativeElement.querySelector('[data-testid="preterm-stage-followup"]') as HTMLButtonElement;
    expect(followUpBtn).toBeTruthy();
    followUpBtn.click();
    fixture.detectChanges();

    text = fixture.nativeElement.textContent as string;
    expect(comp.pretermStage()).toBe('FOLLOW_UP');
    expect(text).toContain('Peso para la edad (EPM) · Niñas');
    expect(text).not.toContain('Peso al nacer · Niñas');
  });

  it('navigates directly to perinatal_history in the patient edit form when clicking edit', () => {
    const comp = fixture.componentInstance;
    comp.growth.referenceFamily.set('PRETERM');
    fixture.detectChanges();

    const editBtn = fixture.nativeElement.querySelector('[data-testid="go-to-patient-perinatal-btn"]') as HTMLButtonElement;
    expect(editBtn).toBeTruthy();
    editBtn.click();

    expect(routerMock.navigate).toHaveBeenCalledWith(['/patients', 101, 'edit'], {
      queryParamsHandling: 'merge',
      fragment: 'perinatal-history',
    });
  });

  it('explains that Seguimiento requires gestational age < 37 weeks for term newborns', () => {
    growthServiceMock.getPatientGrowthCurves.mockReturnValue(
      of({
        ...growthPayload,
        perinatal: {
          gestationalAgeWeeks: 39,
          gestationalAgeDays: 0,
          totalGestationalDays: 273,
          isPreterm: false,
          postmenstrualWeeks: 44,
        },
        pretermCharts: growthPayload.pretermCharts!.map((c) =>
          c.definition.x.variable === 'POSTMENSTRUAL_AGE' ? { ...c, applicable: false, points: [] } : c,
        ),
      }),
    );

    const comp = fixture.componentInstance;
    comp.growth.reload();
    comp.growth.referenceFamily.set('PRETERM');
    comp.selectPretermStage('FOLLOW_UP');
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Recién nacido de término (≥37 sem)');
    expect(text).toContain('edad gestacional menor a 37 semanas');
    expect(text).toContain('menores de 2 años');
  });

  it('automatically displays SAP Libro Verde 2013 Weight-for-age (0 to 19 years) for children over 10 years without the old 10-year cutoff warning', () => {
    growthServiceMock.getPatientGrowthCurves.mockReturnValue(
      of({
        ...growthPayload,
        ageDays: 4500,
        ageFormatted: '12 años, 4 meses',
        referenceSex: 'FEMALE',
        charts: [
          {
            definition: {
              id: 'wfa_sap_girls',
              pdfNumber: 7,
              pdfPage: 37,
              indicator: 'WEIGHT',
              title: 'Peso para la edad',
              sex: 'FEMALE',
              ageMinMonths: 0,
              ageMaxMonths: 228,
              reference: 'SAP 2013',
              dataset: 'wfa_sap_girls',
              measurementMode: '',
              x: { variable: 'AGE', unit: 'meses', min: 0, max: 228, step: 12, minorStep: 2 },
              y: { variable: 'WEIGHT', unit: 'kg', min: 0, max: 75, step: 5, minorStep: 1 },
              percentiles: [3, 10, 50, 90, 97],
              source: 'https://www.scielo.org.ar/scielo.php?script=sci_arttext&pid=S0325-00752009000200005',
            },
            curves: [
              { x: 0, values: [2.44, 2.66, 3.2, 3.81, 4.12] },
              { x: 228, values: [43.13, 45.94, 53.54, 64.47, 71.44] },
            ],
            provenance: {},
            applicable: true,
            points: [
              {
                source: 'ENCOUNTER',
                encounterId: 99,
                date: '2026-05-10',
                ageDays: 4500,
                ageFormatted: '12 años, 4 meses',
                measurementMode: 'STANDING',
                weightKg: 42.5,
                heightCm: 151,
                headCircumferenceCm: null,
                x: 4500 / 30.4375,
                value: 42.5,
                evaluation: { zScore: 0.12, percentile: 54.78 },
              },
            ],
            omitted: 0,
          },
        ],
      }),
    );

    const comp = fixture.componentInstance;
    comp.growth.reload();
    comp.growth.referenceFamily.set('GENERAL');
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).not.toContain('la curva de Peso para la edad cubre hasta los 10 años');
    expect(comp.metric()).toBe('WEIGHT');
    expect(text).toContain('Peso para la edad');
    expect(text).toContain('Niñas · Nacimiento a 19 años · Fuente: Libro Verde SAP 2013');
    expect(text).toContain('Sociedad Argentina de Pediatría (SAP) · Libro Verde 2013');
  });
});
