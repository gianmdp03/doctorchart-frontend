import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ClinicalDemoComponent, ClinicalDemoState } from './clinical-demo.component';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowRight,
  lucideUsers,
  lucideClipboardList,
  lucideSlidersHorizontal,
  lucideFileText,
  lucideFolderOpen,
  lucideActivity,
  lucideStethoscope,
  lucideChevronDown,
} from '@ng-icons/lucide';
import { ThemeToggleComponent } from '../../shared/components/theme-toggle/theme-toggle.component';
import site from '../../core/config/site.config.json';
import { ThemeService } from '../../core/services/theme.service';
import { AuthService } from '../../core/services/auth.service';
import { FEATURE_FLAGS } from '../../core/config/feature-flags';

@Component({
  selector: 'app-landing',
  imports: [RouterLink, NgIcon, ThemeToggleComponent, ClinicalDemoComponent],
  providers: [
    ClinicalDemoState,
    provideIcons({
      lucideArrowRight,
      lucideUsers,
      lucideClipboardList,
      lucideSlidersHorizontal,
      lucideFileText,
      lucideFolderOpen,
      lucideActivity,
      lucideStethoscope,
      lucideChevronDown,
    }),
  ],
  templateUrl: './landing.component.html',
  styleUrl: './landing.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'closeLoginMenu()',
  },
})
export class LandingComponent {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  readonly heroStep = signal(0);
  readonly activeStep = signal(0);
  readonly mobileMenuOpen = signal(false);
  readonly tourSteps = [
    {
      id: 'before-visit',
      label: 'Antes de atender',
      title: 'Conocé la historia antes de empezar.',
      description:
        'Encontrá a Julia en tu directorio. Revisá sus antecedentes y la última consulta desde su ficha, con la información a mano.',
    },
    {
      id: 'during-visit',
      label: 'Durante la consulta',
      title: 'Registrá la atención a tu manera.',
      description:
        'Documentá el motivo, la evolución, el diagnóstico y las indicaciones con los campos de tu especialidad. Probá editar y guardar una consulta en esta demo.',
    },
    {
      id: 'follow-up',
      label: 'En el seguimiento',
      title: 'Retomá la historia donde la dejaste.',
      description:
        'Volvé a los estudios y a las consultas anteriores de Julia. Abrí el documento de ejemplo para explorar cómo se reúne la información en su ficha.',
    },
  ];

  constructor() {
    afterNextRender(() => {
      const host = this.element.nativeElement;
      const steps = Array.from(host.querySelectorAll<HTMLElement>('.tour-step'));
      const desktop = window.matchMedia('(min-width: 1024px)');
      let frame = 0;
      const update = () => {
        frame = 0;
        if (!desktop.matches) return;
        const midpoint = window.innerHeight * 0.48;
        let active = 0;
        steps.forEach((step, index) => {
          if (step.getBoundingClientRect().top <= midpoint) active = index;
        });
        this.activeStep.set(active);
      };
      const schedule = () => {
        if (!frame) frame = window.requestAnimationFrame(update);
      };
      window.addEventListener('scroll', schedule, { passive: true });
      window.addEventListener('resize', schedule, { passive: true });
      update();
      this.destroyRef.onDestroy(() => {
        window.removeEventListener('scroll', schedule);
        window.removeEventListener('resize', schedule);
        window.cancelAnimationFrame(frame);
      });
    });
  }

  selectStep(index: number): void {
    this.activeStep.set(index);
    this.element.nativeElement
      .querySelector('#' + this.tourSteps[index].id)
      ?.scrollIntoView({ block: 'center', behavior: 'instant' });
  }

  stepKey(event: KeyboardEvent, index: number): void {
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        next = (index + 1) % 3;
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        next = (index + 2) % 3;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = 2;
        break;
      default:
        return;
    }
    event.preventDefault();
    this.selectStep(next);
    this.element.nativeElement
      .querySelectorAll<HTMLButtonElement>('.tour-nav button')
      [next]?.focus({ preventScroll: true });
  }

  protected readonly router = inject(Router);
  readonly themeService = inject(ThemeService);
  readonly authService = inject(AuthService);
  readonly appEntryUrl = computed(() =>
    this.authService.isSuperAdmin() ? '/admin/specialties' : '/dashboard',
  );
  readonly loginMenuHover = signal(false);
  readonly loginMenuPinned = signal(false);
  readonly loginMenuOpen = computed(() => this.loginMenuHover() || this.loginMenuPinned());

  onLoginMenuEnter(): void {
    this.loginMenuHover.set(true);
  }

  onLoginMenuLeave(): void {
    this.closeLoginMenu();
  }

  toggleLoginMenu(): void {
    if (this.loginMenuPinned()) {
      this.closeLoginMenu();
    } else {
      this.loginMenuPinned.set(true);
    }
  }

  closeLoginMenu(): void {
    this.loginMenuHover.set(false);
    this.loginMenuPinned.set(false);
  }

  onDocumentClick(event: Event): void {
    const target = event.target as Element | null;
    if (!target?.closest('.login-dropdown')) this.closeLoginMenu();
  }
  readonly signingOut = signal(false);
  readonly signOutError = signal<string | null>(null);

  async signOut(): Promise<void> {
    if (this.signingOut()) return;
    this.signingOut.set(true);
    this.signOutError.set(null);
    try {
      const { error } = await this.authService.signOut();
      if (error) this.signOutError.set('No pudimos cerrar la sesión. Reintentá.');
    } catch {
      this.signOutError.set('No pudimos cerrar la sesión. Reintentá.');
    } finally {
      this.signingOut.set(false);
    }
  }

  readonly bycodeUrl = site.applicationUrls.bycode;
  readonly publicAppointmentsEnabled = FEATURE_FLAGS.PUBLIC_APPOINTMENTS_ENABLED;
  readonly contactUrl = new URL('/#bc-contact', this.bycodeUrl).href;
  readonly productViews = [
    {
      key: 'growth',
      title: 'La evolución, a la vista',
      description:
        'Consultá las mediciones y las curvas de crecimiento desde la ficha del paciente.',
      alt: 'Captura de DoctorChart: curva de peso para la edad con mediciones ficticias de un paciente de demostración.',
      height: 532,
    },
    {
      key: 'vaccines',
      title: 'El calendario de vacunas',
      description:
        'Revisá el calendario y registrá las vacunas aplicadas en las especialidades que incluyen este módulo.',
      alt: 'Captura de DoctorChart: calendario de vacunación de Paciente Demo, con registros ficticios.',
      height: 447,
    },
  ];
  readonly features = [
    {
      icon: 'lucideUsers',
      title: 'Cada paciente, su ficha',
      description:
        'Registrá pacientes, buscá en tu directorio y consultá sus datos desde una ficha individual.',
    },
    {
      icon: 'lucideClipboardList',
      title: 'Una historia que continúa',
      description:
        'Documentá consultas y revisá los registros anteriores para seguir la historia clínica de cada paciente.',
    },
    {
      icon: 'lucideSlidersHorizontal',
      title: 'Fichas a tu medida',
      description:
        'Seleccioná tu especialidad y personalizá las categorías y campos de tus fichas y consultas.',
    },
    {
      icon: 'lucideFileText',
      title: 'Recetas y órdenes',
      description:
        'Prepará recetas y órdenes de estudios, guardalas en el historial e imprimilas desde la ficha.',
    },
    {
      icon: 'lucideFolderOpen',
      title: 'Estudios en su lugar',
      description:
        'Adjuntá PDFs e imágenes a la ficha del paciente para consultar y descargar sus estudios.',
    },
    {
      icon: 'lucideActivity',
      title: 'Seguimiento clínico',
      description:
        'Registrá vacunas y consultá la evolución y las curvas en las especialidades que tienen estos módulos disponibles.',
    },
  ];
  readonly faqs = [
    {
      question: '¿Para quién es DoctorChart?',
      answer:
        'DoctorChart es un espacio de trabajo para profesionales de la salud que necesitan organizar fichas de pacientes y registrar su atención clínica.',
    },
    {
      question: '¿Puedo personalizar las fichas?',
      answer:
        'Sí. Podés seleccionar tu especialidad y configurar las categorías y los campos que usás en las fichas y consultas.',
    },
    {
      question: '¿Todas las especialidades tienen los mismos módulos?',
      answer:
        'Los módulos disponibles dependen de la especialidad y de la configuración de tu espacio. Vacunación y curvas de evolución se muestran cuando corresponden a esa configuración.',
    },
    {
      question: '¿Cómo ingreso?',
      answer:
        'Ingresá con el correo y la contraseña de tu cuenta de Bycode. Si todavía no tenés una, podés crearla desde DoctorChart. Para entrar al espacio clínico necesitás un plan DoctorChart activo; crear la cuenta no activa un plan por sí solo.',
    },
    {
      question: '¿Dónde contrato el plan y gestiono mi cuenta?',
      answer:
        'DoctorChart forma parte del ecosistema Bycode. Podés crear tu cuenta, consultar los planes y contratar desde DoctorChart. Usá la misma cuenta en los demás productos de Bycode.',
    },
    {
      question: '¿Dónde puedo pedir ayuda?',
      answer:
        'El soporte se gestiona desde Bycode: con tu cuenta podés crear un ticket y seguir la respuesta. Si todavía estás evaluando DoctorChart, encontrás los canales del equipo en Contacto en Bycode.',
    },
  ];
}
