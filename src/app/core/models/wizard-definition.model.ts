import historyCategory from './clinical-history-category.json';
/** Canonical v1 JSON contract in backend docs/specialty-wizard. No specialty-specific defaults. */
export type WizardFieldType =
  'TEXT' | 'TEXTAREA' | 'NUMBER' | 'DATE' | 'SELECT' | 'BOOLEAN' | 'FORMULA';
export type WizardFormulaKind =
  'IMC' | 'BSA' | 'TFGE' | 'COCKCROFT' | 'CALCIO_CORREGIDO' | 'CUSTOM';
export type WizardFormulaOperation = 'ADD' | 'SUBTRACT' | 'MULTIPLY' | 'DIVIDE' | 'AVERAGE';
export type WizardFormulaContext =
  'patient.ageYears' | 'patient.gender' | 'patient.latestWeightKg' | 'patient.latestHeightCm';
export type WizardFormulaInput =
  | { fieldKey: string; context?: never; constant?: never }
  | { context: WizardFormulaContext; fieldKey?: never; constant?: never }
  | { constant: number; fieldKey?: never; context?: never };
export interface WizardFormulaDefinition {
  kind: WizardFormulaKind;
  inputs: Record<string, WizardFormulaInput>;
  operation?: WizardFormulaOperation;
}
export interface WizardFieldOption {
  value: string;
  label: string;
}
export interface WizardFieldDefinition {
  key: string;
  label: string;
  type: WizardFieldType;
  required: boolean;
  system?: boolean;
  placeholder?: string | null;
  unit?: string;
  options?: WizardFieldOption[];
  minimum?: number;
  maximum?: number;
  visibleWhen?: { fieldKey: string; equals: boolean };
  formula?: WizardFormulaDefinition;
}
export interface WizardCategoryDefinition {
  key: string;
  title: string;
  enabled: boolean;
  system?: boolean;
  fields: WizardFieldDefinition[];
}
export interface WizardFormDefinition {
  categories: WizardCategoryDefinition[];
}

export const heightMeasurementModeKey = 'heightMeasurementMode';

export const hiddenEncounterFieldKeys: readonly string[] = [heightMeasurementModeKey, 'followUpDate', 'encounter.followUpDate'];

export function visibleEncounterForm(form: WizardFormDefinition): WizardFormDefinition {
  const categories = form.categories.flatMap((category) => {
    const fields = category.fields.filter((field) => !hiddenEncounterFieldKeys.includes(field.key));
    return fields.length === 0 && category.fields.length > 0 ? [] : [{ ...category, fields }];
  });
  return { ...form, categories };
}
export interface WizardModulesConfig {
  MEDICATION_CATALOG: boolean;
  AI_ASSISTANT: boolean;
  GROWTH_CHARTS: boolean;
}
export interface WizardDefinition {
  schemaVersion: 1;
  patientForm: WizardFormDefinition;
  encounterForm: WizardFormDefinition;
  modulesConfig: WizardModulesConfig;
}
export type WizardStepKey = 'specialty' | 'encounter' | 'completed' | `patient:${string}`;
export type WizardSection = 'patientForm' | 'encounterForm';
export type WizardValue = string | number | boolean | null;
export type WizardFormValues = Record<string, WizardValue>;
export interface WizardFormulaResult {
  value: number | null;
  status: 'READY' | 'MISSING_INPUT' | 'DIVISION_BY_ZERO' | 'NOT_APPLICABLE' | 'INVALID_INPUT';
}
export type WizardFormulaResults = Record<string, WizardFormulaResult>;
export interface ClinicalFormRecord {
  version: number;
  workspaceVersion: number;
  formValues: WizardFormValues;
  formulaResults: WizardFormulaResults;
  formDefinitionSnapshot: WizardFormDefinition;
  formulaContext: Record<string, WizardValue>;
}

export const createSystemPatientProfileCategory = (): WizardCategoryDefinition => ({
  key: 'sys_patient_profile',
  title: 'Datos Personales',
  enabled: true,
  system: true,
  fields: [
    {
      key: 'sys_firstName',
      label: 'Nombre',
      type: 'TEXT',
      required: true,
      system: true,
    },
    {
      key: 'sys_lastName',
      label: 'Apellido',
      type: 'TEXT',
      required: true,
      system: true,
    },
    {
      key: 'sys_dni',
      label: 'DNI',
      type: 'TEXT',
      required: true,
      system: true,
    },
    {
      key: 'sys_dob',
      label: 'Fecha de nacimiento',
      type: 'DATE',
      required: true,
      system: true,
    },
    {
      key: 'sys_sex',
      label: 'Sexo',
      type: 'SELECT',
      required: true,
      system: true,
      options: [
        { value: 'MALE', label: 'Masculino' },
        { value: 'FEMALE', label: 'Femenino' },
        { value: 'OTHER', label: 'Otro' },
        { value: 'UNKNOWN', label: 'Sin información' },
      ],
    },
    {
      key: 'sys_phone',
      label: 'Teléfono',
      type: 'TEXT',
      required: false,
      system: true,
    },
    {
      key: 'sys_email',
      label: 'Email',
      type: 'TEXT',
      required: false,
      system: true,
    },
    {
      key: 'sys_insurance',
      label: 'Obra social / Cobertura',
      type: 'TEXT',
      required: false,
      system: true,
    },
    {
      key: 'sys_insurance_affiliate',
      label: 'Nº de afiliado',
      type: 'TEXT',
      required: false,
      system: true,
      placeholder: 'Ej.: 12345678/00 (opcional)',
    },
  ],
});

const AFFILIATE_FIELD_KEYS = new Set([
  'sys_insurance_affiliate',
  'sys_affiliate',
  'affiliateNumber',
  'insuranceMemberNumber',
  'nroAfiliado',
  'numeroAfiliado',
  'afiliado',
  'patient.insurance.affiliate',
  'insuranceInfo',
]);

export const withPatientAffiliateField = (form: WizardFormDefinition): WizardFormDefinition => {
  const hasProfile = form.categories.some((category) => category.key === 'sys_patient_profile');
  const hasAffiliate = form.categories.some((category) =>
    category.fields.some((field) => AFFILIATE_FIELD_KEYS.has(field.key)),
  );
  if (!hasProfile || hasAffiliate) return form;

  const affiliateField: WizardFieldDefinition = {
    key: 'sys_insurance_affiliate',
    label: 'Nº de afiliado',
    type: 'TEXT',
    required: false,
    system: true,
    placeholder: 'Ej.: 12345678/00 (opcional)',
  };

  return {
    ...form,
    categories: form.categories.map((category) => {
      if (category.key !== 'sys_patient_profile') return category;
      const fields: WizardFieldDefinition[] = [];
      let inserted = false;
      for (const field of category.fields) {
        fields.push(field);
        if (!inserted && field.key === 'sys_insurance') {
          fields.push(affiliateField);
          inserted = true;
        }
      }
      if (!inserted) fields.push(affiliateField);
      return { ...category, fields };
    }),
  };
};

const PERINATAL_FIELD_TARGETS: Record<string, string> = {
  gestationalAgeWeeks: 'weeks',
  'patient.perinatalInfo.gestationalAgeWeeks': 'weeks',
  gestationalAgeDays: 'days',
  'patient.perinatalInfo.gestationalAgeDays': 'days',
  birthWeightGrams: 'weight',
  birthWeightKg: 'weight',
  'patient.birthMeasurements.weightKg': 'weight',
  birthLengthCm: 'length',
  birthHeightCm: 'length',
  'patient.birthMeasurements.heightCm': 'length',
  birthHeadCircumferenceCm: 'head',
  'patient.birthMeasurements.headCircumferenceCm': 'head',
};

const DEFAULT_PERINATAL_GROWTH_FIELDS: ReadonlyArray<{
  slot: 'weeks' | 'days' | 'weight' | 'length' | 'head';
  after: 'weeks' | 'days' | 'weight' | 'length' | null;
  field: WizardFieldDefinition;
}> = [
  {
    slot: 'weeks',
    after: null,
    field: {
      key: 'gestationalAgeWeeks',
      label: 'Edad gestacional (EG)',
      type: 'NUMBER',
      unit: 'sem',
      minimum: 22,
      maximum: 44,
      required: false,
      placeholder: '22 a 44',
    },
  },
  {
    slot: 'days',
    after: 'weeks',
    field: {
      key: 'gestationalAgeDays',
      label: 'Edad gestacional (días adicionales)',
      type: 'NUMBER',
      unit: 'días',
      minimum: 0,
      maximum: 6,
      required: false,
      placeholder: '0 a 6 (ej.: 5 para 32+5)',
    },
  },
  {
    slot: 'weight',
    after: 'days',
    field: {
      key: 'birthWeightGrams',
      label: 'Peso al nacer',
      type: 'NUMBER',
      unit: 'g',
      minimum: 0,
      maximum: 10000,
      required: false,
      placeholder: 'Ej.: 1550',
    },
  },
  {
    slot: 'length',
    after: 'weight',
    field: {
      key: 'birthLengthCm',
      label: 'Longitud / talla al nacer',
      type: 'NUMBER',
      unit: 'cm',
      minimum: 10,
      maximum: 80,
      required: false,
      placeholder: 'Ej.: 40.5',
    },
  },
  {
    slot: 'head',
    after: 'length',
    field: {
      key: 'birthHeadCircumferenceCm',
      label: 'Perímetro cefálico al nacer',
      type: 'NUMBER',
      unit: 'cm',
      minimum: 10,
      maximum: 60,
      required: false,
      placeholder: 'Ej.: 28.0',
    },
  },
];

export const withPerinatalGrowthFields = (form: WizardFormDefinition): WizardFormDefinition => {
  const hasPerinatal = form.categories.some((category) => category.key === 'perinatal_history');
  if (!hasPerinatal) return form;

  const presentSlots = new Set<string>();
  const existingKeys = new Set<string>();
  for (const category of form.categories) {
    for (const field of category.fields) {
      existingKeys.add(field.key);
      const slot = PERINATAL_FIELD_TARGETS[field.key];
      if (slot) presentSlots.add(slot);
    }
  }
  if (DEFAULT_PERINATAL_GROWTH_FIELDS.every((spec) => presentSlots.has(spec.slot))) {
    return form;
  }

  return {
    ...form,
    categories: form.categories.map((category) => {
      if (category.key !== 'perinatal_history') return category;
      const fields = [...category.fields];
      for (const spec of DEFAULT_PERINATAL_GROWTH_FIELDS) {
        if (presentSlots.has(spec.slot) || existingKeys.has(spec.field.key)) continue;
        let insertIdx = -1;
        if (spec.after) {
          for (let i = 0; i < fields.length; i++) {
            if (PERINATAL_FIELD_TARGETS[fields[i].key] === spec.after) {
              insertIdx = i + 1;
            }
          }
        }
        if (insertIdx < 0) insertIdx = 0;
        fields.splice(insertIdx, 0, structuredClone(spec.field));
        presentSlots.add(spec.slot);
        existingKeys.add(spec.field.key);
      }
      return { ...category, fields };
    }),
  };
};

export const createDefaultWizardDefinition = (): WizardDefinition => ({
  schemaVersion: 1,
  patientForm: {
    categories: [createSystemPatientProfileCategory(), createClinicalHistoryCategory()],
  },
  encounterForm: {
    categories: [],
  },
  modulesConfig: {
    MEDICATION_CATALOG: false,
    AI_ASSISTANT: false,
    GROWTH_CHARTS: false,
  },
});

export const createClinicalHistoryCategory = (): WizardCategoryDefinition =>
  structuredClone(historyCategory) as WizardCategoryDefinition;
// Normalize legacy locks without adding removed categories or mutating snapshots.
export const withClinicalHistory = (form: WizardFormDefinition): WizardFormDefinition => ({
  ...form,
  categories: form.categories.map(category => {
    if (category.key !== 'sys_clinical_history') return category;
    const { system: _system, ...editable } = category;
    return {
      ...editable,
      fields: category.fields.map(({ system: _system, ...field }) => field),
    };
  }),
});
export const CLINICAL_HISTORY_GROUPS = [
  {
    status: 'sys_allergyStatus',
    details: 'sys_allergies',
    kind: 'ALLERGY',
    title: 'Alergias',
    icon: 'lucideShieldAlert',
    hint: 'Sustancias y reacciones conocidas.',
  },
  {
    status: 'sys_conditionStatus',
    details: 'sys_conditions',
    kind: 'PROBLEM',
    title: 'Problemas de salud',
    icon: 'lucideHeartPulse',
    hint: 'Enfermedades o condiciones en seguimiento.',
  },
  {
    status: 'sys_medicationStatus',
    details: 'sys_medications',
    kind: 'MEDICATION',
    title: 'Medicación habitual',
    icon: 'lucidePill',
    hint: 'Tratamientos que utiliza actualmente.',
  },
] as const;
export const clinicalHistoryValid = (values: WizardFormValues, form?: WizardFormDefinition): boolean =>
  CLINICAL_HISTORY_GROUPS.every((g) => {
    const active = form?.categories.filter(category => category.enabled).flatMap(category => category.fields);
    if (active && (!active.some(field => field.key === g.status) || !active.some(field => field.key === g.details))) return true;
    const details = String(values[g.details] ?? '').trim();
    return details.length <= 4000 && (values[g.status] === 'PRESENT' ? !!details : !details);
  });
