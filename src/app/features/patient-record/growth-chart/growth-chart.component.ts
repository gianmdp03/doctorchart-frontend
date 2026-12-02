import { ChangeDetectionStrategy, Component, computed, effect, input, signal, afterNextRender, DestroyRef, ElementRef, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { CdkConnectedOverlay, CdkOverlayOrigin, ConnectedPosition } from '@angular/cdk/overlay';
import { CdkScrollable } from '@angular/cdk/scrolling';
import {
  ClinicalEncounterList,
  ConsultationType,
} from '../../../core/models/clinical-encounter.model';
import { scaleLinear } from 'd3-scale';
import { line } from 'd3-shape';
import {
  GrowthAxis,
  GrowthCurvePoint,
  PatientGrowthChart,
  PatientGrowthPoint,
} from '../../../core/models/growth-chart.model';

const GREEN = '#16a34a';
const ORANGE = '#ea580c';
const RED = '#dc2626';
const COLORS = [RED, ORANGE, GREEN, ORANGE, RED];
// Both markers occupy the same 9 × 9 SVG-unit frame as the previous dots.
const HEART =
  'M0 4.5 C-1 3.5 -4.5 1 -4.5 -1.5 C-4.5 -3.157 -3.157 -4.5 -1.5 -4.5 C-0.75 -4.5 0 -3.75 0 -2.5 C0 -3.75 0.75 -4.5 1.5 -4.5 C3.157 -4.5 4.5 -3.157 4.5 -1.5 C4.5 1 1 3.5 0 4.5 Z';
const STAR =
  'M0 -4.5 L1.39 -1.37 L4.5 -1.06 L2.25 1.29 L2.78 4.5 L0 2.88 L-2.78 4.5 L-2.25 1.29 L-4.5 -1.06 L-1.39 -1.37 Z';

/** D3 computes geometry; Angular owns the SVG DOM, accessibility and state. */
@Component({
  selector: 'app-growth-chart',
  imports: [DecimalPipe, RouterLink, CdkConnectedOverlay, CdkOverlayOrigin, CdkScrollable],
  templateUrl: './growth-chart.component.html',
  styleUrl: './growth-chart.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GrowthChartComponent {
  readonly chart = input.required<PatientGrowthChart>();
  readonly encounters = input<ReadonlyMap<number, ClinicalEncounterList>>(new Map());
  readonly expandedFrame = signal(false);
  readonly focusedPoint = signal<PatientGrowthPoint | null>(null);
  readonly tooltipOrigin = signal<CdkOverlayOrigin | null>(null);
  readonly focusedEncounter = computed(() => {
    const id = this.focusedPoint()?.encounterId;
    return id == null ? null : (this.encounters().get(id) ?? null);
  });
  readonly tooltipPositions: ConnectedPosition[] = [
    { originX: 'center', originY: 'top', overlayX: 'center', overlayY: 'bottom', offsetY: -12 },
    { originX: 'center', originY: 'bottom', overlayX: 'center', overlayY: 'top', offsetY: 12 },
  ];
  private hideTimer?: ReturnType<typeof setTimeout>;
  readonly clipId = computed(() => `oms-plot-${this.definition().id}`);
  readonly compact = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  get plot() { return this.compact() ? { left: 46, right: 310, top: 24, bottom: 255 } : { left: 68, right: 976, top: 24, bottom: 420 }; }
  readonly viewBox = computed(() => this.compact() ? '0 0 350 315' : '0 0 1080 492');
  private mobileTicks(values: number[], count: number): number[] { if (!this.compact() || values.length <= count) return values; return values.filter((_, i) => i % Math.ceil((values.length - 1) / (count - 1)) === 0 || i === values.length - 1); }
  private observeSize(): void {
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(entries => this.compact.set(entries[0].contentRect.width < 650));
      observer.observe(this.host.nativeElement); this.destroyRef.onDestroy(() => observer.disconnect());
    });
  }
  readonly definition = computed(() => this.chart().definition);
  readonly usesStandardDeviations = computed(() => !!this.definition().standardDeviations);
  readonly isSap = computed(() => this.definition().reference === 'SAP 2013');
  readonly usesYearsOnly = computed(
    () => (this.usesStandardDeviations() && this.definition().ageMaxMonths > 36) || this.isSap(),
  );
  readonly latestMeasurement = computed(() => this.chart().points.at(-1) ?? null);
  readonly sexLabel = computed(() => (this.definition().sex === 'FEMALE' ? 'Niñas' : 'Niños'));
  readonly markerPath = computed(() => (this.definition().sex === 'FEMALE' ? HEART : STAR));
  readonly markerLabel = computed(() =>
    this.definition().sex === 'FEMALE' ? 'corazones rosas' : 'estrellas azules',
  );
  readonly isPreterm = computed(() => this.definition().reference === 'INTERGROWTH-21st');
  readonly sourceShortLabel = computed(() => {
    switch (this.definition().reference) {
      case 'WHO 2006':
        return 'OMS 2006';
      case 'WHO 2007':
        return 'OMS 2007';
      case 'SAP 2013':
        return 'Libro Verde SAP 2013';
      case 'Myrelid 2002':
        return 'Myrelid 2002 (INAN)';
      case 'INTERGROWTH-21st':
        return 'INTERGROWTH-21st (SAP 2020)';
    }
  });
  readonly percentileHeaderLabel = computed(() => {
    if (this.isPreterm()) return 'Percentil INTERGROWTH-21st / Z';
    if (this.isSap()) return 'Percentil SAP / Z';
    return 'Percentil OMS / Z';
  });
  readonly curveOriginPrefix = computed(() => {
    if (this.isPreterm()) return 'INTERGROWTH-21st';
    if (this.isSap()) return 'SAP';
    return 'OMS';
  });
  readonly hasTermMarker = computed(
    () =>
      this.definition().x.variable === 'POSTMENSTRUAL_AGE' &&
      this.axes().x.min < 37 &&
      this.axes().x.max > 37,
  );
  readonly middlePercentileLabel = computed(() => {
    const p = this.definition().percentiles ?? [];
    return p.includes(10) && p.includes(90) ? 'P10 y P90' : 'P15 y P85';
  });
  readonly rangeLabel = computed(() => {
    const d = this.definition();
    if (d.x.variable === 'GESTATIONAL_AGE') {
      return `${d.x.min} a ${d.x.max - 1}+6 semanas EG`;
    }
    if (d.x.variable === 'POSTMENSTRUAL_AGE') {
      return `${d.x.min} a ${d.x.max} semanas EPM`;
    }
    return `${d.ageMinMonths === 0 ? 'Nacimiento' : `${d.ageMinMonths / 12} años`} a ${d.ageMaxMonths / 12} años`;
  });
  readonly evaluatedCount = computed(
    () => this.chart().points.filter((p) => p.evaluation !== null).length,
  );
  readonly outsidePDFCount = computed(
    () =>
      this.chart().points.filter((p) => !this.inFrame(p, this.definition().x, this.definition().y))
        .length,
  );
  readonly axes = computed(() => {
    const d = this.definition();
    if (!this.expandedFrame() || !this.chart().points.length) return { x: d.x, y: d.y };
    const bounds = this.chart().points.reduce(
      (b, p) => ({
        minX: Math.min(b.minX, p.x),
        maxX: Math.max(b.maxX, p.x),
        minY: Math.min(b.minY, p.value),
        maxY: Math.max(b.maxY, p.value),
      }),
      { minX: d.x.min, maxX: d.x.max, minY: d.y.min, maxY: d.y.max },
    );
    return {
      x: {
        ...d.x,
        min: Math.min(d.x.min, Math.floor(bounds.minX / d.x.step) * d.x.step),
        max: Math.max(d.x.max, Math.ceil(bounds.maxX / d.x.step) * d.x.step),
      },
      y: {
        ...d.y,
        min: Math.min(d.y.min, Math.floor(bounds.minY / d.y.step) * d.y.step),
        max: Math.max(d.y.max, Math.ceil(bounds.maxY / d.y.step) * d.y.step),
      },
    };
  });
  readonly xScale = computed(() =>
    scaleLinear()
      .domain([this.axes().x.min, this.axes().x.max])
      .range([this.plot.left, this.plot.right]),
  );
  readonly yScale = computed(() =>
    scaleLinear()
      .domain([this.axes().y.min, this.axes().y.max])
      .range([this.plot.bottom, this.plot.top]),
  );
  readonly xGrid = computed(() => this.mobileTicks(this.ticks(this.axes().x, true), 16));
  readonly yGrid = computed(() => this.mobileTicks(this.ticks(this.axes().y, true), 16));
  readonly xLabels = computed(() => {
    if (this.usesYearsOnly() || this.compact() && this.isBoysBMIUnderFive()) return [];
    const values = this.ticks(this.axes().x, false);
    if (this.compact() && this.definition().x.variable === 'AGE') {
      const axis = this.axes().x, step = axis.max - axis.min >= 36 ? 12 : axis.max - axis.min >= 18 ? 6 : 3;
      return this.mobileTicks(values.filter(value => value % step === 0 || value === axis.min || value === axis.max), 6);
    }
    return this.mobileTicks(values, 5);
  });
  readonly yLabels = computed(() => this.mobileTicks(this.ticks(this.axes().y, false), 7));
  readonly years = computed(() => {
    const x = this.axes().x;
    if (x.variable !== 'AGE') return [];
    if (this.compact() && this.isBoysBMIUnderFive()) {
      return this.ticks({ ...x, step: 12 }, false);
    }
    if (this.usesStandardDeviations()) {
      return this.mobileTicks(this.ticks({ ...x, step: 12 }, false), 4);
    }
    return this.mobileTicks(this.xGrid().filter((t) => t % 12 === 0), 4);
  });
  readonly visiblePoints = computed(() =>
    this.chart().points.filter((p) => this.inFrame(p, this.axes().x, this.axes().y)),
  );
  readonly isBoysBMIUnderFive = computed(() => this.definition().id === 'bfa06_boys');
  readonly hasBMITransition = computed(
    () =>
      this.definition().dataset.startsWith('bfa06') &&
      this.chart().curves.some((p) => p.x < 24) &&
      this.chart().curves.some((p) => p.x > 24) &&
      this.axes().x.min < 24 &&
      this.axes().x.max > 24,
  );
  readonly deviationColors = [GREEN, ORANGE, RED, RED];
  readonly curvePaths = computed(() => {
    const points = this.splitBMITransition(this.chart().curves);
    const { standardDeviations, percentiles } = this.definition();
    const inFrame = this.chart().curves.filter(
      (p) => p.x <= this.axes().x.max && p.x >= this.axes().x.min,
    );
    return (standardDeviations ?? percentiles).map((value, i) => {
      const magnitude = Math.abs(value);
      const style = standardDeviations ? ['de-median', '', 'de-middle', 'de-outer'][magnitude] : '';
      return {
        value,
        percentile: standardDeviations ? null : value,
        deviation: standardDeviations ? value : null,
        label: standardDeviations ? this.deviationLabel(value) : String(value),
        color: standardDeviations ? this.deviationColors[magnitude] : COLORS[i],
        style,
        path:
          line<GrowthCurvePoint | null>()
            .defined((p) => p !== null && p.values[i] != null)
            .x((p) => this.xScale()(p!.x))
            .y((p) => this.yScale()(p!.values[i]!))(points) ?? '',
        end: inFrame.filter((p) => p.values[i] != null).at(-1)?.values[i],
      };
    });
  });
  readonly curveLabels = computed(() => {
    const { min, max } = this.axes().y;
    const labels = this.curvePaths().flatMap((curve) => {
      if (curve.end == null || curve.end < min || curve.end > max) return [];
      const anchorY = this.yScale()(curve.end);
      return [{ ...curve, anchorY, labelY: anchorY }];
    });
    if (!this.usesStandardDeviations()) return labels;

    // Keep adjacent DE labels legible at small widths, with leaders back to the trace heights.
    labels.reverse();
    const gap = this.compact() ? 11 : 13;
    let previous = this.plot.top - gap;
    for (const label of labels) {
      label.labelY = Math.max(label.anchorY, previous + gap);
      previous = label.labelY;
    }
    if (!labels.length) return labels;
    const correction = labels.reduce((shift, label) => shift + label.labelY - label.anchorY, 0)
      / labels.length;
    const shift = Math.min(
      labels[0].labelY - this.plot.top,
      Math.max(correction, previous - this.plot.bottom),
    );
    return labels.map((label) => ({ ...label, labelY: label.labelY - shift }));
  });
  readonly patientPath = computed(
    () =>
      line<PatientGrowthPoint | null>()
        .defined((p) => p !== null && this.inFrame(p, this.axes().x, this.axes().y))
        .x((p) => this.xScale()(p!.x))
        .y((p) => this.yScale()(p!.value))(this.splitBMITransition(this.chart().points)) ?? '',
  );
  readonly xTitle = computed(() => {
    const v = this.definition().x.variable;
    if (v === 'AGE') {
      return this.usesYearsOnly() ? 'Edad (años)' : 'Edad (meses y años cumplidos)';
    }
    if (v === 'GESTATIONAL_AGE') {
      return 'Edad gestacional al nacer (semanas)';
    }
    if (v === 'POSTMENSTRUAL_AGE') {
      return 'Edad posmenstrual (semanas)';
    }
    return `${v === 'LENGTH' ? 'Longitud' : 'Estatura'} (cm)`;
  });
  readonly yTitle = computed(
    () =>
      ({
        WEIGHT: 'Peso',
        LENGTH: 'Longitud',
        HEIGHT: this.usesStandardDeviations() ? 'Talla' : 'Estatura',
        HEAD_CIRCUMFERENCE: 'Perímetro cefálico',
        BMI: 'IMC',
        AGE: 'Edad',
        GESTATIONAL_AGE: 'Edad gestacional',
        POSTMENSTRUAL_AGE: 'Edad posmenstrual',
      })[this.definition().y.variable] + ` (${this.definition().y.unit})`,
  );
  constructor() {
    this.observeSize();
    effect((onCleanup) => {
      this.chart();
      this.expandedFrame.set(false);
      this.hidePoint();
      onCleanup(() => this.cancelHide());
    });
  }
  showPoint(point: PatientGrowthPoint, origin: CdkOverlayOrigin): void {
    this.cancelHide();
    this.tooltipOrigin.set(origin);
    this.focusedPoint.set(point);
  }
  cancelHide(): void {
    clearTimeout(this.hideTimer);
    this.hideTimer = undefined;
  }
  scheduleHide(): void {
    this.cancelHide();
    // Let the pointer cross the small gap to the summary without dismissing it.
    this.hideTimer = setTimeout(() => this.hidePoint(), 150);
  }
  hidePoint(): void {
    this.cancelHide();
    this.focusedPoint.set(null);
    this.tooltipOrigin.set(null);
  }
  consultationLabel(type: ConsultationType): string {
    return {
      FIRST_VISIT: 'Primera consulta',
      FOLLOW_UP: 'Seguimiento',
      ROUTINE_CHECKUP: 'Control de rutina',
      EMERGENCY: 'Urgencia',
      INTERCONSULTATION: 'Interconsulta',
    }[type];
  }
  brief(value: string): string {
    const text = value.trim().replace(/\s+/g, ' ');
    return text.length > 160 ? text.slice(0, 157).trimEnd() + '…' : text;
  }
  private ticks(axis: GrowthAxis, minor: boolean): number[] {
    const step = minor ? axis.minorStep : axis.step;
    const first = Math.ceil(axis.min / step) * step;
    const count = Math.floor((axis.max - first) / step) + 1;
    // A severely erroneous measurement must not create millions of DOM nodes.
    const stride = Math.max(1, Math.ceil(count / 240));
    return Array.from({ length: Math.ceil(count / stride) }, (_, i) =>
      Number((first + i * step * stride).toFixed(6)),
    );
  }
  private splitBMITransition<T extends { x: number }>(points: T[]): (T | null)[] {
    if (!this.hasBMITransition()) return points;
    const segments: (T | null)[] = [];
    let previous: T | undefined;
    for (const point of points) {
      if (previous && previous.x < 24 && point.x >= 24) segments.push(null);
      segments.push(point);
      previous = point;
    }
    return segments;
  }
  isMajorTick(value: number, axis: GrowthAxis): boolean {
    return Math.abs(value / axis.step - Math.round(value / axis.step)) < 1e-6;
  }
  private inFrame(p: PatientGrowthPoint, x: GrowthAxis, y: GrowthAxis): boolean {
    return (
      Number.isFinite(p.x) &&
      Number.isFinite(p.value) &&
      p.x >= x.min &&
      p.x <= x.max &&
      p.value >= y.min &&
      p.value <= y.max
    );
  }
  deviationLabel(value: number): string {
    const sign = value < 0 ? '−' : value > 0 ? '+' : '';
    return sign + Math.abs(value) + ' DE';
  }
  monthLabel(value: number): string {
    return value % 12 === 0 ? '' : String(value % 12);
  }
  yearTickLabel(tick: number): string {
    if (this.isSap() && !this.compact()) {
      return tick === 0 ? 'Nac.' : String(tick / 12);
    }
    return tick === 0 ? 'Nacimiento' : `${tick / 12}${tick === 12 ? ' año' : ' años'}`;
  }
  formatDate(value: string): string {
    return value.split('-').reverse().join('/');
  }
  percentileLabel(point: PatientGrowthPoint): string {
    const e = point.evaluation;
    if (!e) return 'Sin evaluación';
    if (e.percentileLimit) return `P${e.percentileLimit}`;
    return `P${e.percentile!.toFixed(2)}`;
  }
  weeksDaysLabel(weeksDecimal: number): string {
    const whole = Math.floor(weeksDecimal + 1e-6);
    const days = Math.round((weeksDecimal - whole) * 7);
    if (days <= 0) return `${whole} sem`;
    if (days >= 7) return `${whole + 1} sem`;
    return `${whole}+${days} sem`;
  }
  tooltip(point: PatientGrowthPoint): string {
    const xCtx = this.isPreterm()
      ? `${this.definition().x.variable === 'GESTATIONAL_AGE' ? 'EG' : 'EPM'} ${this.weeksDaysLabel(point.x)} · `
      : '';
    const measurement = `${this.formatDate(point.date)} · ${xCtx}${point.ageFormatted} (${point.ageDays} días) · ${point.value.toFixed(3)} ${this.definition().y.unit}`;
    if (this.usesStandardDeviations()) return measurement;
    return `${measurement} · ${this.percentileLabel(point)}${point.evaluation ? ` · Z ${point.evaluation.zScore.toFixed(3)}` : ''}${point.adjustmentCm ? ` · Conversión ${point.adjustmentCm > 0 ? '+' : ''}${point.adjustmentCm} cm` : ''}${point.note ? ` · ${point.note}` : ''}`;
  }
}
