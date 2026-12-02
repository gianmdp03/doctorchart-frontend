import { isPlatformBrowser } from '@angular/common';
import { Component, computed, inject, PLATFORM_ID } from '@angular/core';
import { ActivePatientService } from '../../../core/services/active-patient.service';
import { PatientRecordActionsService } from '../../../core/experience/patient-record-actions.service';
import { ClinicalDocumentPrintService } from '../../../core/services/clinical-document-print.service';
import { DoctorSignaturesService } from '../../../core/services/doctor-signatures.service';
import { ClinicalEncounterDetail } from '../../../core/models/clinical-encounter.model';
import { ClinicalTimelineComponent } from '../clinical-timeline/clinical-timeline.component';
import { EncounterFormComponent } from '../../encounter-form/encounter-form.component';
import { PatientEncountersStore } from './patient-encounters.store';
import { AnnulmentPromptComponent } from '../annulment-prompt.component';

@Component({
  selector: 'app-patient-encounters',
  imports: [ClinicalTimelineComponent, EncounterFormComponent, AnnulmentPromptComponent],
  templateUrl: './patient-encounters.component.html',
  styleUrl: './patient-encounters.component.css',
})
export class PatientEncountersComponent {
  readonly history = inject(PatientEncountersStore);
  readonly activePatientService = inject(ActivePatientService);
  readonly recordActions = inject(PatientRecordActionsService);
  private readonly printService = inject(ClinicalDocumentPrintService);
  private readonly signaturesService = inject(DoctorSignaturesService);
  private readonly platformId = inject(PLATFORM_ID);

  readonly patientId = computed(() => this.activePatientService.patientId() ?? 0);
  readonly patientName = computed(() => this.activePatientService.activePatient()?.fullName ?? '');

  onEncounterCreated(encounter: ClinicalEncounterDetail): void {
    this.history.cancelCreatingEncounter();
    const patientId = this.activePatientService.patientId();
    if (patientId) {
      this.history.loadEncounters(patientId);
    }
  }

  onPrintCompleteHistory(range: { fromDate?: string; toDate?: string }): void {
    const id = this.patientId();
    if (!id || !this.recordActions.has('PRINT_DOCUMENT')) return;
    if (isPlatformBrowser(this.platformId) && typeof window !== 'undefined') {
      this.printService.openPreview({
        source: 'COMPLETE_CLINICAL_HISTORY',
        patientId: id,
        fromDate: range.fromDate,
        toDate: range.toDate,
        signatureChoice: this.signaturesService.selectedChoice(),
      });
    }
  }
}
