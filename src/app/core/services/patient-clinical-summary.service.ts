import { Injectable } from '@angular/core';
import {
  CreateClinicalSummaryRequest,
  PatientClinicalSummary,
  UpdateClinicalSummaryRequest,
} from '../models/patient-clinical-summary.model';
import { PatientSubresourceService } from './patient-subresource.service';

@Injectable({ providedIn: 'root' })
export class PatientClinicalSummaryService extends PatientSubresourceService<
  PatientClinicalSummary,
  CreateClinicalSummaryRequest,
  UpdateClinicalSummaryRequest
> {
  protected readonly resourcePath = 'clinical-summaries';
}
