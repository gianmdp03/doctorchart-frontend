import {
  BiologicalSex,
  GrowthEvaluation,
  GrowthObservation,
  GrowthReferenceChart,
  MeasurementMode,
  PatientGrowthChart,
  PatientGrowthPoint,
  PatientGrowthResponse,
  PatientPerinatalGrowthInfo,
} from '../app/core/models/growth-chart.model';
import { PerinatalInfo } from '../app/core/models/clinical-records.model';

const DAYS_PER_MONTH = 30.4375;
const CENTILE_Z = [-1.8807936081512509, -1.0364333894937898, 0, 1.0364333894937898, 1.8807936081512509];
const PRETERM_CENTILE_Z = [-1.8807936081512509, -1.2815515655446004, 0, 1.2815515655446004, 1.8807936081512509];

let cachedCatalog: GrowthReferenceChart[] | null = null;

export async function loadGrowthCatalog(): Promise<GrowthReferenceChart[]> {
  if (cachedCatalog) return cachedCatalog;
  const mod = await import('../app/core/testing/growth-catalog.json');
  cachedCatalog = (mod.default ?? mod) as unknown as GrowthReferenceChart[];
  return cachedCatalog;
}

function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const ans =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t *
          (1.00002368 +
            t *
              (0.37409196 +
                t *
                  (0.09678418 +
                    t *
                      (-0.18628806 +
                        t *
                          (0.27886807 +
                            t *
                              (-1.13520398 +
                                t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))),
    );
  return x >= 0 ? ans : 2 - ans;
}

function interpolateCurveValues(curves: GrowthReferenceChart['curves'], x: number): (number | null)[] | null {
  if (!curves.length || x < curves[0].x || x > curves[curves.length - 1].x) return null;
  let lo = 0;
  let hi = curves.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (curves[mid].x < x) lo = mid + 1;
    else hi = mid;
  }
  if (curves[lo].x === x || lo === 0) return curves[lo].values;
  const a = curves[lo - 1];
  const b = curves[lo];
  const f = (x - a.x) / (b.x - a.x);
  return a.values.map((av, i) => {
    const bv = b.values[i];
    if (av == null || bv == null) return null;
    return av + f * (bv - av);
  });
}

function evaluateAgainstPercentiles(
  curves: GrowthReferenceChart['curves'],
  x: number,
  value: number,
  centiles: readonly number[] = CENTILE_Z,
): GrowthEvaluation | null {
  const vals = interpolateCurveValues(curves, x);
  if (!vals || vals.length !== 5 || vals.some((v) => v == null)) return null;
  const nums = vals as number[];
  let z: number;
  if (value <= nums[0]) {
    const slope = (centiles[1] - centiles[0]) / Math.max(1e-6, nums[1] - nums[0]);
    z = centiles[0] + (value - nums[0]) * slope;
  } else if (value >= nums[4]) {
    const slope = (centiles[4] - centiles[3]) / Math.max(1e-6, nums[4] - nums[3]);
    z = centiles[4] + (value - nums[4]) * slope;
  } else {
    let idx = 0;
    while (idx < 3 && value > nums[idx + 1]) idx++;
    const f = (value - nums[idx]) / Math.max(1e-6, nums[idx + 1] - nums[idx]);
    z = centiles[idx] + f * (centiles[idx + 1] - centiles[idx]);
  }
  if (!Number.isFinite(z)) return null;
  if (z < -3) return { zScore: z, percentile: null, percentileLimit: '<0.135' };
  if (z > 3) return { zScore: z, percentile: null, percentileLimit: '>99.865' };
  return { zScore: z, percentile: 50 * erfc(-z / Math.SQRT2) };
}

function resolveMode(mode: MeasurementMode, ageDays: number): MeasurementMode {
  if (mode === 'RECUMBENT' || mode === 'STANDING') return mode;
  if (ageDays < 0) return 'UNKNOWN';
  return ageDays <= 730 ? 'RECUMBENT' : 'STANDING';
}

function normalizeHeight(obs: ObsWithMode): { height: number; adjustmentCm: number } | null {
  if (obs.heightCm == null || !Number.isFinite(obs.heightCm) || obs.heightCm <= 0) return null;
  if (obs.mode !== 'RECUMBENT' && obs.mode !== 'STANDING') return null;
  let adjustmentCm = 0;
  if (obs.ageDays <= 730 && obs.mode === 'STANDING') adjustmentCm = 0.7;
  else if (obs.ageDays >= 731 && obs.mode === 'RECUMBENT') {
    if (obs.ageDays > 1856) return null;
    adjustmentCm = -0.7;
  }
  const height = obs.heightCm + adjustmentCm;
  return Number.isFinite(height) && height > 0 ? { height, adjustmentCm } : null;
}

type ObsWithMode = GrowthObservation & { mode: MeasurementMode };

function isChartApplicable(def: GrowthReferenceChart['definition'], sex: BiologicalSex, ageDays: number): boolean {
  if (def.sex !== sex || ageDays < 0) return false;
  const ageMonths = ageDays / DAYS_PER_MONTH;
  if (def.reference === 'SAP 2013') {
    return ageDays > 3652 && ageMonths > 120 && ageMonths <= def.ageMaxMonths;
  }
  if (def.reference === 'WHO 2006') {
    if (def.ageMinMonths === 24) return ageDays >= 731 && ageDays <= 1856;
    if (def.ageMaxMonths === 24) return ageDays >= 0 && ageDays <= 730;
    return ageDays >= 0 && ageDays <= 1856;
  }
  return ageDays > 1856 && ageMonths >= 61 && ageMonths <= def.ageMaxMonths;
}

function isPointInDomain(def: GrowthReferenceChart['definition'], sex: BiologicalSex, ageDays: number): boolean {
  if (def.reference === 'SAP 2013') {
    if (def.sex !== sex || ageDays < 0) return false;
    const ageMonths = ageDays / DAYS_PER_MONTH;
    return ageMonths >= def.ageMinMonths && ageMonths <= def.ageMaxMonths;
  }
  return isChartApplicable(def, sex, ageDays);
}

function buildPoint(chart: GrowthReferenceChart, obs: GrowthObservation): PatientGrowthPoint | null {
  const def = chart.definition;
  if (!isPointInDomain(def, def.sex, obs.ageDays)) return null;
  const resolvedMode = resolveMode(obs.measurementMode, obs.ageDays);
  const effectiveObs: ObsWithMode = { ...obs, measurementMode: resolvedMode, mode: resolvedMode };
  let x = obs.ageDays / DAYS_PER_MONTH;
  let value = 0;
  let adjustmentCm = 0;
  let note: string | undefined;

  if (def.indicator === 'WEIGHT') {
    if (!obs.weightKg || obs.weightKg <= 0) return null;
    value = obs.weightKg;
  } else if (def.indicator === 'HEAD_CIRCUMFERENCE') {
    if (!obs.headCircumferenceCm || obs.headCircumferenceCm <= 0) return null;
    value = obs.headCircumferenceCm;
  } else {
    const norm = normalizeHeight(effectiveObs);
    if (!norm) {
      if ((def.indicator === 'LENGTH' || def.indicator === 'HEIGHT') && obs.heightCm && obs.heightCm > 0) {
        return {
          ...obs,
          measurementMode: resolvedMode,
          x,
          value: obs.heightCm,
          evaluation: null,
          note: 'Posición de medición sin confirmar: valor registrado, sin evaluación OMS.',
        };
      }
      return null;
    }
    adjustmentCm = norm.adjustmentCm;
    if (def.indicator === 'LENGTH' || def.indicator === 'HEIGHT') {
      value = norm.height;
    } else if (def.indicator === 'BMI') {
      if (!obs.weightKg || obs.weightKg <= 0) return null;
      value = obs.weightKg / Math.pow(norm.height / 100, 2);
    } else {
      if (!obs.weightKg || obs.weightKg <= 0) return null;
      value = obs.weightKg;
      x = norm.height;
    }
    if (adjustmentCm !== 0) {
      note = 'Conversión OMS de posición de medición; se conserva el valor original.';
    }
  }

  const centiles = def.percentiles.includes(10) ? PRETERM_CENTILE_Z : CENTILE_Z;
  const evaluation = def.standardDeviations ? null : evaluateAgainstPercentiles(chart.curves, x, value, centiles);
  return {
    ...obs,
    measurementMode: resolvedMode,
    x,
    value,
    evaluation,
    ...(adjustmentCm ? { adjustmentCm } : {}),
    ...(note ? { note } : {}),
  };
}

export function ageDaysBetween(birthDate: string, targetDate: string): number {
  const b = new Date(birthDate + 'T00:00:00Z');
  const t = new Date(targetDate + 'T00:00:00Z');
  if (Number.isNaN(b.getTime()) || Number.isNaN(t.getTime())) return -1;
  return Math.round((t.getTime() - b.getTime()) / 86_400_000);
}

export function buildPatientGrowthResponse(
  catalog: GrowthReferenceChart[],
  params: {
    patientId: number;
    birthDate: string;
    asOfDate: string;
    ageFormatted: string;
    systemGender?: string | null;
    requestedSex?: BiologicalSex | null;
    observations: GrowthObservation[];
    measurementModes?: Record<string, Exclude<MeasurementMode, 'UNKNOWN'>>;
    perinatalInfo?: PerinatalInfo | null;
  },
): PatientGrowthResponse {
  const ageDays = ageDaysBetween(params.birthDate, params.asOfDate);
  const sysSex: BiologicalSex | '' =
    params.systemGender === 'MALE' || params.systemGender === 'FEMALE' ? params.systemGender : '';
  const effectiveSex: BiologicalSex | '' = params.requestedSex || sysSex;
  const sexSource = params.requestedSex ? 'VIEW_CONFIRMATION' : sysSex ? 'SYSTEM_SEX' : '';

  if (ageDays < 0 || !/^\d{4}-\d{2}-\d{2}$/.test(params.birthDate)) {
    return {
      patientId: params.patientId,
      birthDate: params.birthDate,
      asOfDate: params.asOfDate,
      ageDays: Math.max(0, ageDays),
      ageFormatted: params.ageFormatted,
      referenceSex: effectiveSex,
      sexSource,
      status: 'INVALID_BIRTH_DATE',
      observations: params.observations,
      charts: [],
    };
  }

  if (!effectiveSex) {
    return {
      patientId: params.patientId,
      birthDate: params.birthDate,
      asOfDate: params.asOfDate,
      ageDays,
      ageFormatted: params.ageFormatted,
      referenceSex: '',
      sexSource: '',
      status: 'REFERENCE_SEX_REQUIRED',
      observations: params.observations,
      charts: [],
    };
  }

  const overriddenObs = params.observations.map((o) => {
    const key = o.source === 'BIRTH' ? 'BIRTH' : String(o.encounterId ?? '');
    const override = params.measurementModes?.[key];
    return override ? { ...o, measurementMode: override } : o;
  });

  const charts: PatientGrowthChart[] = catalog
    .filter((c) => c.definition.sex === effectiveSex)
    .map((c) => {
      const applicable = isChartApplicable(c.definition, effectiveSex, ageDays);
      const points: PatientGrowthPoint[] = [];
      let omitted = 0;
      if (c.definition.reference === 'SAP 2013') {
        const hasOverTenObs = overriddenObs.some(
          (obs) =>
            isChartApplicable(c.definition, effectiveSex, obs.ageDays) &&
            typeof obs.weightKg === 'number' &&
            obs.weightKg > 0,
        );
        if (!applicable && !hasOverTenObs) {
          return { ...c, applicable, points, omitted };
        }
        for (const obs of overriddenObs) {
          if (!isPointInDomain(c.definition, effectiveSex, obs.ageDays)) continue;
          const pt = buildPoint(c, obs);
          if (pt) points.push(pt);
          else omitted++;
        }
        return { ...c, applicable, points, omitted };
      }
      for (const obs of overriddenObs) {
        if (!isChartApplicable(c.definition, effectiveSex, obs.ageDays)) continue;
        const pt = buildPoint(c, obs);
        if (pt) points.push(pt);
        else omitted++;
      }
      return { ...c, applicable, points, omitted };
    });

  const perinatal = buildPerinatalSummary(params.perinatalInfo, ageDays);
  const pretermCharts = buildDemoPretermCharts(
    effectiveSex,
    params.perinatalInfo ?? null,
    ageDays,
    overriddenObs,
  );

  return {
    patientId: params.patientId,
    birthDate: params.birthDate,
    asOfDate: params.asOfDate,
    ageDays,
    ageFormatted: params.ageFormatted,
    referenceSex: effectiveSex,
    sexSource,
    status: 'READY',
    observations: overriddenObs,
    charts,
    perinatal,
    pretermCharts,
  };
}

function buildPerinatalSummary(
  info: PerinatalInfo | null | undefined,
  ageDays: number,
): PatientPerinatalGrowthInfo | null {
  if (!info || info.gestationalAgeWeeks == null) return null;
  const gaWeeks = info.gestationalAgeWeeks;
  const gaDays = info.gestationalAgeDays ?? 0;
  const totalGestationalDays = gaWeeks * 7 + gaDays;
  const isPreterm = totalGestationalDays < 37 * 7;
  const correctedAgeDays = isPreterm ? ageDays - (280 - totalGestationalDays) : null;
  return {
    gestationalAgeWeeks: gaWeeks,
    gestationalAgeDays: gaDays,
    totalGestationalDays,
    isPreterm,
    postmenstrualWeeks: (totalGestationalDays + Math.max(0, ageDays)) / 7,
    ...(correctedAgeDays !== null ? { correctedAgeDays } : {}),
  };
}

function buildDemoPretermCharts(
  sex: BiologicalSex,
  info: PerinatalInfo | null,
  ageDays: number,
  observations: GrowthObservation[],
): PatientGrowthChart[] {
  const sexNum = sex === 'MALE' ? 1 : 0;
  const sexKey = sex === 'MALE' ? 'boys' : 'girls';
  const sexLabel = sex === 'MALE' ? 'Niños' : 'Niñas';
  const gaDays =
    info && info.gestationalAgeWeeks != null
      ? info.gestationalAgeWeeks * 7 + (info.gestationalAgeDays ?? 0)
      : null;
  const isPreterm = gaDays !== null && gaDays < 259;

  const evalParam = (mu: number, sigma: number, logNormal: boolean, z: number): number =>
    logNormal ? Math.exp(mu + z * sigma) : mu + z * sigma;

  const makePNGCurves = (
    metric: 'WEIGHT' | 'LENGTH' | 'HEAD_CIRCUMFERENCE',
    x: number,
  ): [number, number, boolean] => {
    const x2 = x * x;
    if (metric === 'WEIGHT') {
      return [
        2.591277 - 0.01155 * Math.sqrt(x) - 2201.705 / x2 + 0.0911639 * sexNum,
        0.1470258 + 505.92394 / x2 - (140.0576 / x2) * Math.log(x),
        true,
      ];
    }
    if (metric === 'LENGTH') {
      return [
        4.136244 - 547.0018 / x2 + 0.0026066 * x + 0.0314961 * sexNum,
        0.050489 + 310.44761 / x2 - (90.0742 / x2) * Math.log(x),
        true,
      ];
    }
    return [
      55.53617 - 852.0059 / x + 0.7957903 * sexNum,
      3.0582292 + 3910.05 / x2 - 180.5625 / x,
      false,
    ];
  };

  const specs: Array<{
    id: string;
    indicator: 'WEIGHT' | 'LENGTH' | 'HEAD_CIRCUMFERENCE';
    title: string;
    yMin: number;
    yMax: number;
    yStep: number;
    yMinor: number;
    unit: string;
  }> = [
    {
      id: `preterm_png_weight_${sexKey}`,
      indicator: 'WEIGHT',
      title: `Peso para la edad (EPM) · ${sexLabel}`,
      yMin: 0,
      yMax: 11,
      yStep: 1,
      yMinor: 0.5,
      unit: 'kg',
    },
    {
      id: `preterm_png_length_${sexKey}`,
      indicator: 'LENGTH',
      title: `Longitud para la edad (EPM) · ${sexLabel}`,
      yMin: 25,
      yMax: 75,
      yStep: 5,
      yMinor: 1,
      unit: 'cm',
    },
    {
      id: `preterm_png_head_${sexKey}`,
      indicator: 'HEAD_CIRCUMFERENCE',
      title: `Perímetro cefálico para la edad (EPM) · ${sexLabel}`,
      yMin: 20,
      yMax: 50,
      yStep: 5,
      yMinor: 1,
      unit: 'cm',
    },
  ];

  const makeVPNSParams = (
    metric: 'WEIGHT' | 'LENGTH' | 'HEAD_CIRCUMFERENCE',
    gaWeeks: number,
  ): [number, number, boolean] => {
    if (metric === 'WEIGHT') {
      return [-7.00303 + 1.325911 * Math.sqrt(gaWeeks) + 0.0571937 * sexNum, Math.sqrt(0.0373218), true];
    }
    if (metric === 'LENGTH') {
      return [1.307633 + 1.270022 * gaWeeks + 0.4263885 * sexNum, Math.sqrt(6.757543), false];
    }
    return [0.7866522 + 0.887638 * gaWeeks + 0.2513385 * sexNum, Math.sqrt(2.433481), false];
  };

  const birthSpecs: Array<{
    id: string;
    indicator: 'WEIGHT' | 'LENGTH' | 'HEAD_CIRCUMFERENCE';
    title: string;
    yMin: number;
    yMax: number;
    yStep: number;
    yMinor: number;
    unit: string;
  }> = [
    {
      id: `preterm_nbs_lt33_weight_${sexKey}`,
      indicator: 'WEIGHT',
      title: `Peso al nacer · ${sexLabel}`,
      yMin: 0,
      yMax: 3,
      yStep: 0.5,
      yMinor: 0.1,
      unit: 'kg',
    },
    {
      id: `preterm_nbs_lt33_length_${sexKey}`,
      indicator: 'LENGTH',
      title: `Longitud al nacer · ${sexLabel}`,
      yMin: 25,
      yMax: 50,
      yStep: 5,
      yMinor: 1,
      unit: 'cm',
    },
    {
      id: `preterm_nbs_lt33_head_${sexKey}`,
      indicator: 'HEAD_CIRCUMFERENCE',
      title: `Perímetro cefálico al nacer · ${sexLabel}`,
      yMin: 18,
      yMax: 36,
      yStep: 2,
      yMinor: 1,
      unit: 'cm',
    },
  ];

  type PretermSpec = (typeof specs)[number];
  const buildPretermChartGroup = (
    groupSpecs: PretermSpec[],
    ageMinMonths: number,
    ageMaxMonths: number,
    x: PatientGrowthChart['definition']['x'],
    applicable: boolean,
    curves: Array<{ x: number; values: (number | null)[] }>,
    collectPoints: (sp: PretermSpec) => PatientGrowthPoint[],
  ): PatientGrowthChart[] =>
    groupSpecs.map((sp) => {
      const points = collectPoints(sp);
      return {
        definition: {
          id: sp.id,
          pdfNumber: 1,
          pdfPage: 0,
          indicator: sp.indicator,
          title: sp.title,
          sex,
          ageMinMonths,
          ageMaxMonths,
          reference: 'INTERGROWTH-21st',
          dataset: sp.id,
          measurementMode: 'RECUMBENT',
          x,
          y: { variable: sp.indicator, unit: sp.unit, min: sp.yMin, max: sp.yMax, step: sp.yStep, minorStep: sp.yMinor },
          percentiles: [3, 10, 50, 90, 97],
          source: 'https://www.sap.org.ar/uploads/consensos/consensos_recomendaciones-para-la-evaluacion-del-tamano-al-nacer-y-del-crecimiento-posnatal-de-los-recien-nacidos-prematuros-106.pdf',
        },
        curves,
        provenance: {},
        applicable,
        points,
        omitted: 0,
      };
    });

  const valueForMetric = (obs: GrowthObservation, indicator: PretermSpec['indicator']): number | null | undefined =>
    indicator === 'WEIGHT' ? obs.weightKg : indicator === 'LENGTH' ? obs.heightCm : obs.headCircumferenceCm;

  const birthCharts = birthSpecs.flatMap((sp) => {
    const curves = Array.from({ length: 231 - 168 }, (_, i) => {
      const x = (168 + i) / 7;
      const [mu, sigma, ln] = makeVPNSParams(sp.indicator, x);
      return { x, values: PRETERM_CENTILE_Z.map((z) => evalParam(mu, sigma, ln, z)) };
    });
    const applicable = gaDays !== null && gaDays >= 168 && gaDays < 231;
    return buildPretermChartGroup(
      [sp],
      24,
      33,
      { variable: 'GESTATIONAL_AGE', unit: 'semanas', min: 24, max: 33, step: 1, minorStep: 1 },
      applicable,
      curves,
      () => {
        if (!applicable || gaDays === null) return [];
        const x = gaDays / 7;
        return observations.flatMap((obs) => {
          const val = obs.source === 'BIRTH' ? valueForMetric(obs, sp.indicator) : null;
          return val && val > 0
            ? [{ ...obs, x, value: val, evaluation: evaluateAgainstPercentiles(curves, x, val, PRETERM_CENTILE_Z) }]
            : [];
        });
      },
    );
  });

  const followUpCharts = specs.flatMap((sp) => {
    const curves = Array.from({ length: 64 - 27 + 1 }, (_, i) => {
      const w = 27 + i;
      const [mu, sigma, ln] = makePNGCurves(sp.indicator, w);
      return { x: w, values: PRETERM_CENTILE_Z.map((z) => evalParam(mu, sigma, ln, z)) };
    });
    const applicable = isPreterm && ageDays >= 0 && ageDays <= 730;
    return buildPretermChartGroup(
      [sp],
      27,
      64,
      { variable: 'POSTMENSTRUAL_AGE', unit: 'semanas', min: 27, max: 64, step: 3, minorStep: 1 },
      applicable,
      curves,
      () => {
        if (!isPreterm || gaDays === null) return [];
        return observations.flatMap((obs) => {
          if (obs.source === 'BIRTH' || obs.ageDays < 0) return [];
          const obsPmaDays = gaDays + obs.ageDays;
          const val = obsPmaDays >= 189 && obsPmaDays <= 448 ? valueForMetric(obs, sp.indicator) : null;
          if (!val || val <= 0) return [];
          const x = obsPmaDays / 7;
          return [{ ...obs, x, value: val, evaluation: evaluateAgainstPercentiles(curves, x, val, PRETERM_CENTILE_Z) }];
        });
      },
    );
  });

  return [...birthCharts, ...followUpCharts];
}
