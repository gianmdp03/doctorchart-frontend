import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIconComponent, provideIcons } from '@ng-icons/core';
import {
  lucideAlertCircle,
  lucideArrowRight,
  lucideCheckCircle2,
  lucideGlobe,
  lucideListChecks,
} from '@ng-icons/lucide';
import { TurnosSetupStepKey } from './turnos-setup.models';
import { TurnosSetupService } from './turnos-setup.service';

export type ReadinessBannerContext = 'dashboard' | 'calendar' | 'clinics' | 'schedules' | 'publication' | 'secretaries';

@Component({
  selector: 'app-turnos-readiness-banner',
  imports: [RouterLink, NgIconComponent],
  providers: [
    provideIcons({
      lucideAlertCircle,
      lucideArrowRight,
      lucideCheckCircle2,
      lucideGlobe,
      lucideListChecks,
    }),
  ],
  templateUrl: './turnos-readiness-banner.component.html',
  styleUrl: './turnos-readiness-banner.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TurnosReadinessBannerComponent implements OnInit {
  private readonly setup = inject(TurnosSetupService);

  readonly context = input.required<ReadinessBannerContext>();
  readonly compact = input(false);

  readonly loaded = this.setup.loaded;
  readonly readiness = this.setup.readiness;

  readonly variant = computed<'none' | 'initial' | 'partial_publication' | 'partial_progress'>(() => {
    if (!this.loaded()) return 'none';
    const r = this.readiness();
    if (r.initialSetupCompleted) return 'none';

    const ctx = this.context();
    if (!r.hasOperationalModality || !r.hasConfiguredSchedule) {
      return ctx === 'dashboard' || ctx === 'calendar' || ctx === 'schedules' || ctx === 'publication'
        ? 'initial'
        : 'partial_progress';
    }
    if (r.onlineBookingAvailable && r.onlineBookingReadiness !== 'published_active') {
      return 'partial_publication';
    }
    return 'partial_progress';
  });

  readonly targetStep = computed<TurnosSetupStepKey>(() => {
    const r = this.readiness();
    if (this.variant() === 'partial_publication') return 'publication';
    return r.recommendedResumeStep;
  });

  readonly heading = computed(() => {
    const r = this.readiness();
    const ctx = this.context();
    if (this.variant() === 'partial_publication') {
      return r.onlineBookingReadiness === 'paused_by_user'
        ? 'Tus reservas online están pausadas'
        : 'Tus horarios están listos, pero falta publicar tus reservas online';
    }
    if (r.mode === 'resume_partial') {
      return 'Te faltan pocos pasos para completar tus turnos';
    }
    switch (ctx) {
      case 'dashboard':
        return 'Configurá tus turnos para empezar a recibir pacientes';
      case 'calendar':
        return 'Configurá tus turnos para empezar a usar la agenda';
      case 'schedules':
        return 'Primero definí dónde y cómo atendés';
      case 'publication':
        return 'Prepará tus sedes y horarios antes de publicar';
      case 'secretaries':
        return 'Configurá tus consultorios antes de asignar secretaría';
      default:
        return 'Empezá con el asistente guiado de turnos';
    }
  });

  readonly description = computed(() => {
    const r = this.readiness();
    if (this.variant() === 'partial_publication') {
      return r.onlineBookingReadiness === 'paused_by_user'
        ? 'Mientras permanezcan pausadas, tus pacientes no pueden reservar nuevos turnos por internet. Podés reactivarlas cuando quieras.'
        : 'Ya configuraste tus consultorios y horarios, pero todavía no activaste tu página pública. Publicá tus reservas para que tus pacientes puedan sacar turno online.';
    }
    if (!r.hasOperationalModality) {
      return 'El asistente te guía paso a paso para crear consultorios o habilitar teleconsultas, cargar tus horarios y publicar tu página de reservas online.';
    }
    if (r.teleconsultationNeedsGoogle) {
      return 'Activaste teleconsultas, pero falta vincular tu cuenta de Google para generar automáticamente los enlaces de Google Meet.';
    }
    return 'Ya tenés modalidades cargadas. Ahora definí tus días y franjas de atención y publicá tus reservas online para empezar a recibir pacientes.';
  });

  readonly ctaLabel = computed(() => {
    if (this.variant() === 'partial_publication') {
      return this.readiness().onlineBookingReadiness === 'paused_by_user'
        ? 'Revisar publicación'
        : 'Publicar reservas online';
    }
    return this.readiness().mode === 'resume_partial' ? 'Continuar configuración' : 'Configurar turnos';
  });

  ngOnInit(): void {
    void this.setup.ensureLoaded();
  }
}
