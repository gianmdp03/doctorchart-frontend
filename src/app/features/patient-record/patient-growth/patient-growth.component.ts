import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { GrowthChartComponent } from '../growth-chart/growth-chart.component';
import { PatientGrowthStore } from './patient-growth.store';
import { PatientEncountersStore } from '../patient-encounters/patient-encounters.store';
import { GrowthMetricType } from '../../../core/models/growth-chart.model';
import { PerinatalProfileUpdateRequest } from '../../../core/services/patient-growth.service';

@Component({
  selector: 'app-patient-growth',
  imports: [GrowthChartComponent, ReactiveFormsModule],
  templateUrl: './patient-growth.component.html',
  styleUrl: './patient-growth.component.css',
})
export class PatientGrowthComponent {
  readonly growth = inject(PatientGrowthStore);
  private readonly history = inject(PatientEncountersStore);
  private readonly fb = inject(FormBuilder);

  readonly encounters = computed(() => new Map(this.history.encounters().map((e) => [e.id, e])));
  readonly isDown = computed(() => this.growth.referenceFamily() === 'DOWN');
  readonly isPretermTab = computed(() => this.growth.referenceFamily() === 'PRETERM');
  readonly editingPerinatal = signal(false);
  readonly perinatalValidationError = signal<string | null>(null);

  readonly perinatalForm = this.fb.group({
    gestationalAgeWeeks: [null as number | null, [Validators.required, Validators.min(22), Validators.max(44)]],
    gestationalAgeDays: [0 as number | null, [Validators.required, Validators.min(0), Validators.max(6)]],
    weightKg: [null as number | null, [Validators.min(0.1), Validators.max(10)]],
    heightCm: [null as number | null, [Validators.min(10), Validators.max(80)]],
    headCircumferenceCm: [null as number | null, [Validators.min(10), Validators.max(60)]],
  });

  readonly metricOptions = computed(() => {
    if (this.isDown()) return this.growth.downCategories();
    if (this.isPretermTab()) return this.growth.pretermCategories();
    return this.growth.categories();
  });

  readonly metric = computed(() => {
    if (this.isDown()) {
      const selected = this.growth.selectedDownMetric();
      return selected === 'ALL' ||
        this.metricOptions().some((option) => option.indicator === selected)
        ? selected
        : this.metricOptions()[0]?.indicator;
    }
    if (this.isPretermTab()) {
      const selected = this.growth.selectedPretermMetric();
      return selected === 'ALL' ||
        this.metricOptions().some((option) => option.indicator === selected)
        ? selected
        : this.metricOptions()[0]?.indicator;
    }
    return this.growth.effectiveMetric();
  });

  readonly visibleCharts = computed(() => {
    if (this.isDown()) {
      return this.growth
        .downCharts()
        .filter((chart) => this.metric() === 'ALL' || this.metric() === chart.definition.indicator);
    }
    if (this.isPretermTab()) {
      return this.growth
        .pretermCharts()
        .filter((chart) => this.metric() === 'ALL' || this.metric() === chart.definition.indicator);
    }
    return this.growth.visibleCharts();
  });

  readonly visiblePretermBirthCharts = computed(() =>
    this.visibleCharts().filter((c) => c.definition.x.variable === 'GESTATIONAL_AGE'),
  );

  readonly visiblePretermPostnatalCharts = computed(() =>
    this.visibleCharts().filter((c) => c.definition.x.variable === 'POSTMENSTRUAL_AGE'),
  );

  readonly pretermPmaSummary = computed(() => {
    const p = this.growth.perinatal();
    if (!p) return null;
    const whole = Math.floor(p.postmenstrualWeeks + 1e-6);
    const days = Math.round((p.postmenstrualWeeks - whole) * 7);
    return days > 0 && days < 7 ? `${whole}+${days} sem EPM` : `${whole} sem EPM`;
  });

  selectMetric(metric: GrowthMetricType | 'ALL'): void {
    if (this.isDown()) {
      if (metric === 'HEIGHT' || metric === 'BMI' || metric === 'ALL') {
        this.growth.selectedDownMetric.set(metric);
      }
      return;
    }
    if (this.isPretermTab()) {
      this.growth.selectedPretermMetric.set(metric);
      return;
    }
    this.growth.selectedGrowthMetric.set(metric);
  }

  openPerinatalEditor(): void {
    const patient = this.growth.activePatientService.activePatient();
    const peri = patient?.personalHistory?.perinatalInfo;
    const birth = patient?.personalHistory?.birthMeasurements;
    this.perinatalForm.reset({
      gestationalAgeWeeks: peri?.gestationalAgeWeeks ?? null,
      gestationalAgeDays: peri?.gestationalAgeDays ?? 0,
      weightKg: birth?.weightKg ?? null,
      heightCm: birth?.heightCm ?? null,
      headCircumferenceCm: birth?.headCircumferenceCm ?? null,
    });
    this.perinatalValidationError.set(null);
    this.growth.perinatalSaveError.set(null);
    this.editingPerinatal.set(true);
  }

  cancelPerinatalEditor(): void {
    this.perinatalValidationError.set(null);
    this.editingPerinatal.set(false);
  }

  savePerinatalProfile(): void {
    const patient = this.growth.activePatientService.activePatient();
    if (!patient) return;
    const raw = this.perinatalForm.getRawValue();
    if (raw.gestationalAgeWeeks === null || raw.gestationalAgeWeeks === undefined || `${raw.gestationalAgeWeeks}` === '') {
      this.perinatalValidationError.set('Ingresá las semanas de edad gestacional (22 a 44) para activar las curvas de prematuros.');
      return;
    }
    const weeks = Number(raw.gestationalAgeWeeks);
    const days = raw.gestationalAgeDays !== null && raw.gestationalAgeDays !== undefined && `${raw.gestationalAgeDays}` !== ''
      ? Number(raw.gestationalAgeDays)
      : 0;
    if (!Number.isInteger(weeks) || weeks < 22 || weeks > 44) {
      this.perinatalValidationError.set('La edad gestacional debe estar entre 22 y 44 semanas.');
      return;
    }
    if (!Number.isInteger(days) || days < 0 || days > 6 || (weeks === 44 && days > 0)) {
      this.perinatalValidationError.set('Los días de edad gestacional deben estar entre 0 y 6.');
      return;
    }
    const payload: PerinatalProfileUpdateRequest = {
      expectedVersion: patient.version,
      gestationalAgeWeeks: weeks,
      gestationalAgeDays: days,
      weightKg: raw.weightKg !== null && raw.weightKg !== undefined && `${raw.weightKg}` !== '' ? Number(raw.weightKg) : null,
      heightCm: raw.heightCm !== null && raw.heightCm !== undefined && `${raw.heightCm}` !== '' ? Number(raw.heightCm) : null,
      headCircumferenceCm:
        raw.headCircumferenceCm !== null && raw.headCircumferenceCm !== undefined && `${raw.headCircumferenceCm}` !== ''
          ? Number(raw.headCircumferenceCm)
          : null,
    };
    this.perinatalValidationError.set(null);
    this.growth.savePerinatalProfile(payload, () => {
      this.editingPerinatal.set(false);
    });
  }

  clearPerinatalProfile(): void {
    const patient = this.growth.activePatientService.activePatient();
    if (!patient) return;
    this.perinatalValidationError.set(null);
    this.growth.savePerinatalProfile(
      {
        expectedVersion: patient.version,
        gestationalAgeWeeks: null,
        gestationalAgeDays: null,
        weightKg: null,
        heightCm: null,
        headCircumferenceCm: null,
      },
      () => {
        this.editingPerinatal.set(false);
      },
    );
  }
}
