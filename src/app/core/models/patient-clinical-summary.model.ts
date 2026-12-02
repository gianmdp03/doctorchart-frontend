export interface PatientClinicalSummary {
  id: number;
  patientId: number;
  specialtyContextId: number;
  authorUserId: string;
  label: string;
  documentTitle: string;
  location: string;
  includePerinatal: boolean;
  diagnosisText: string;
  presentIllnessText: string;
  treatmentText: string;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface CreateClinicalSummaryRequest {
  label: string;
  documentTitle: string;
  location: string;
  includePerinatal: boolean;
  diagnosisText: string;
  presentIllnessText: string;
  treatmentText: string;
}

export interface UpdateClinicalSummaryRequest extends CreateClinicalSummaryRequest {
  expectedVersion: number;
  reason?: string;
}
