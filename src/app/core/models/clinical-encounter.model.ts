import { AnthropometricMeasurements } from './clinical-records.model';
import { SpecialtySummary } from './specialty.model';
import { ClinicalFormRecord, WizardFormValues } from './wizard-definition.model';

export type ConsultationType =
  | 'FIRST_VISIT'
  | 'FOLLOW_UP'
  | 'ROUTINE_CHECKUP'
  | 'EMERGENCY'
  | 'INTERCONSULTATION';

export const CONSULTATION_TYPE_OPTIONS: readonly { value: ConsultationType; label: string }[] = [
  { value: 'FIRST_VISIT', label: 'Primera consulta' },
  { value: 'FOLLOW_UP', label: 'Control / seguimiento' },
  { value: 'ROUTINE_CHECKUP', label: 'Chequeo de rutina' },
  { value: 'EMERGENCY', label: 'Urgencia' },
  { value: 'INTERCONSULTATION', label: 'Interconsulta' },
];

export function getConsultationTypeLabel(type: string): string {
  return CONSULTATION_TYPE_OPTIONS.find((option) => option.value === type)?.label ?? type;
}

export interface VitalSigns {
  systolicBloodPressure?: number | null;
  diastolicBloodPressure?: number | null;
  heartRate?: number | null;
  respiratoryRate?: number | null;
  temperatureCelsius?: number | null;
  oxygenSaturationPercent?: number | null;
}

export interface PrescriptionItem {
  medicationName: string;
  dosage: string;
  administrationRoute: string;
  frequency: string;
  durationDays?: number | null;
  instructions?: string;
}

export interface DiagnosisItem {
  code: string;
  description: string;
  isChronic?: boolean;
}

export interface ClinicalEncounterRequest {
  patientId: number;
  workspaceVersion: number;
  consultationType: ConsultationType;
  templateId?: number;
  templateVersion?: number;
  values: WizardFormValues;
}
export interface ClinicalEncounterUpdateRequest {
  reason?: string;
  expectedVersion: number;
  encounterDate?: string;
  consultationType: ConsultationType;
  values: WizardFormValues;
}
export interface ClinicalEncounterDetail extends ClinicalEncounterList {
  physicalExamination?: string | null;
  secondaryDiagnoses?: DiagnosisItem[] | null;
  clinicalImpression?: string | null;
  diagnosticOrders?: string[] | null;
}
export interface ClinicalEncounterList extends ClinicalFormRecord {
  id: number;
  specialtyContextId: number;
  patientId: number;
  patientFullName?: string | null;
  encounterDate: string;
  specialtyId: number;
  specialty: SpecialtySummary;
  encounterTemplateId?: number | null;
  encounterTemplateName?: string | null;
  consultationType: ConsultationType;
  chiefComplaint?: string | null;
  disease?: string | null;
  primaryDiagnosisCode?: string | null;
  primaryDiagnosisDescription?: string | null;
  measurements?: AnthropometricMeasurements | null;
  vitalSigns?: VitalSigns | null;
  prescriptions?: PrescriptionItem[] | null;
  historyOfPresentIllness?: string | null;
  treatmentPlan?: string | null;
  followUpInstructions?: string | null;
  followUpDate?: string | null;
}

export interface DashboardRecentEncounter {
  encounter: ClinicalEncounterList;
  patientAgeLabel: string;
  patientNationalId: string | null;
  encounterLocalDate: string;
}
export interface ClinicalEncounterDashboard {
  totalPatients: number;
  asOfDate: string;
  encountersThisMonth: number;
  encountersToday: number;
  recentEncounters: DashboardRecentEncounter[];
  upcomingFollowUps: UpcomingFollowUp[];
  patientActivity?: {
    monthlyPatients: { month: string; patients: number }[];
    firstVisitsThisMonth: number;
    withoutEncounters: number;
    patientsWithoutEncounter: { patientId: number; patientFullName: string }[];
  };
}

export interface UpcomingFollowUp {
  encounterId: number;
  patientId: number;
  patientFullName: string;
  followUpDate: string;
}
