import { Component, computed, inject, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { lucideArrowLeft, lucideContact, lucideUser } from '@ng-icons/lucide';
import { PatientRecordActionsService } from '../../../core/experience/patient-record-actions.service';
import { ActivePatientService } from '../../../core/services/active-patient.service';
import {
  WizardFormDefinition,
  WizardFormValues,
  withPatientAffiliateField,
  withPerinatalGrowthFields,
} from '../../../core/models/wizard-definition.model';
import { DynamicFormRendererComponent } from '../../dynamic-form-renderer/dynamic-form-renderer.component';
import { ClinicalOverviewComponent } from './clinical-overview.component';
@Component({
  selector: 'app-patient-summary',
  imports: [DynamicFormRendererComponent, NgIcon, ClinicalOverviewComponent],
  providers: [provideIcons({ lucideArrowLeft, lucideContact, lucideUser })],
  templateUrl: './patient-summary.component.html',
  styleUrl: './patient-summary.component.css',
})
export class PatientSummaryComponent {
  readonly recordActions = inject(PatientRecordActionsService);
  private readonly activePatientService = inject(ActivePatientService);
  readonly editPatient = output<void>();
  readonly patientFormDefinition = computed<WizardFormDefinition | null>(() => {
    const snapshot = this.activePatientService.activePatient()?.formDefinitionSnapshot ?? null;
    return snapshot ? withPerinatalGrowthFields(withPatientAffiliateField(snapshot)) : null;
  });

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fragment = toSignal(this.route.fragment, { initialValue: this.route.snapshot.fragment });
  readonly categories = computed(() => {
    const categories = this.patientFormDefinition()?.categories.filter(category => category.enabled) ?? [];
    const clinicalHistory = categories.find(category => category.key === 'sys_clinical_history');
    const repeatedHistoryTitle = categories.some(category =>
      category !== clinicalHistory && category.title === clinicalHistory?.title,
    );
    return categories.map(category => ({
      key: category.key,
      label: repeatedHistoryTitle && category === clinicalHistory
        ? 'Alergias, salud y medicación'
        : category.title,
    }));
  });
  readonly detailsOpen = computed(() => {
    const fragment = this.fragment();
    return !!this.patientFormDefinition() && (fragment === 'patient-details' || fragment === 'clinical-history' || fragment?.startsWith('record-category-'));
  });
  readonly categoryKey = computed(() => {
    const fragment = this.fragment();
    const key = fragment === 'clinical-history'
      ? 'sys_clinical_history'
      : fragment?.startsWith('record-category-') ? fragment.slice('record-category-'.length) : undefined;
    return this.categories().find(category => category.key === key)?.key ?? this.categories()[0]?.key;
  });

  navigate(fragment?: string): void {
    void this.router.navigate([], {
      relativeTo: this.route, queryParams: { tab: 'summary' }, queryParamsHandling: 'merge', fragment,
    });
  }

  readonly patientFormValues = computed<WizardFormValues>(
    () => this.activePatientService.activePatient()?.formValues ?? {},
  );

  readonly patientFormulaResults = computed(
    () => this.activePatientService.activePatient()?.formulaResults ?? {},
  );
}
