import { WorkspaceStore } from '../../core/services/workspace.store';
import { CLINICAL_NAVIGATION } from '../../core/experience/clinical-navigation';
import { ClinicalNavigationItem } from '../../core/experience/clinical-navigation';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SidebarComponent } from './sidebar.component';
import { DoctorSpecialtyService } from '../../core/services/doctor-specialty.service';
import { DoctorProfileService } from '../../core/services/doctor-profile.service';
import { AuthService } from '../../core/services/auth.service';
import { TurnosSetupService } from '../../features/scheduling/turnos-setup.service';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';

describe('SidebarComponent', () => {
  let component: SidebarComponent;
  let fixture: ComponentFixture<SidebarComponent>;

  let authServiceMock: any;
  let specialtyServiceMock: any;
  let profileServiceMock: any;
  const navigation = signal<ClinicalNavigationItem[]>([]);
  const clinicsEnabled = signal<boolean>(false);

  beforeEach(async () => {
    vi.stubGlobal('innerWidth', 1440);
    navigation.set(Object.values(CLINICAL_NAVIGATION));
    clinicsEnabled.set(false);
    authServiceMock = {
      isLoggedIn: signal(true),
      isSuperAdmin: signal(false),
      doctorchartPlanTier: signal('PRO'),
      userName: signal('Carlos Gómez'),
    };

    specialtyServiceMock = {
      activeSpecialty: signal('PEDIATRICS'),
      currentSpecialtyOption: signal({
        value: 'PEDIATRICS',
        label: 'Pediatría y Neonatología',
        shortLabel: 'Pediatría',
        icon: 'baby',
      }),
    };

    profileServiceMock = {
      profile: signal({ specialty: 'PEDIATRICS' }),
      hasSpecialty: signal(true),
    };

    await TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        provideRouter([]),
        { provide: WorkspaceStore, useValue: { navigation, clinicsEnabled, contexts: () => [], hasReadyContext:()=>navigation().length>0 } },
        { provide: AuthService, useValue: authServiceMock },
        { provide: DoctorSpecialtyService, useValue: specialtyServiceMock },
        { provide: DoctorProfileService, useValue: profileServiceMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SidebarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => vi.unstubAllGlobals());

  it('should create the sidebar component', () => {
    expect(component).toBeTruthy();
  });

  it('should not render redundant profile in the sidebar footer', () => {
    const el = fixture.nativeElement as HTMLElement;
    const profileRow = el.querySelector('.footer-profile-row');
    expect(profileRow).toBeNull();
  });

  it('should render all nav icons including sliders', () => {
    const icons = fixture.nativeElement.querySelectorAll('.sidebar-nav ng-icon');
    expect(icons.length).toBe(6);
    icons.forEach((ic: HTMLElement) => {
      const svg = ic.querySelector('svg');
      expect(svg).toBeTruthy();
    });
  });

  it('keeps Turnos navigation hidden while clinicsEnabled is false and renders the 3 entries when enabled', () => {
    expect(fixture.nativeElement.querySelector('[data-testid="sidebar-turnos-overview-link"]')).toBeNull();
    clinicsEnabled.set(true);
    fixture.detectChanges();
    const overviewLink = fixture.nativeElement.querySelector(
      '[data-testid="sidebar-turnos-overview-link"]',
    ) as HTMLAnchorElement | null;
    expect(overviewLink).not.toBeNull();
    expect(overviewLink?.getAttribute('href')).toBe('/scheduling/overview');
    expect(overviewLink?.textContent).toContain('Panel de turnos');
  });

  it('renders only server-selected entries in server order', () => {
    navigation.set([CLINICAL_NAVIGATION.DASHBOARD, CLINICAL_NAVIGATION.PATIENTS, CLINICAL_NAVIGATION.WIZARD]);
    fixture.detectChanges();
    const links = [...fixture.nativeElement.querySelectorAll('.sidebar-nav a')] as HTMLAnchorElement[];
    expect(links.map(link => link.getAttribute('href'))).toEqual(['/specialties', '/profile', '/dashboard', '/patients', '/onboarding/setup']);
    expect(fixture.nativeElement.textContent).not.toContain('Vacunación');
    navigation.set([CLINICAL_NAVIGATION.DASHBOARD, CLINICAL_NAVIGATION.VACCINATION, CLINICAL_NAVIGATION.PATIENTS, CLINICAL_NAVIGATION.WIZARD]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.sidebar-nav a')[3].getAttribute('href')).toBe('/vaccination-calendar');
  });

  it('shows the 3 consolidated scheduling entries with Configurar turnos first in Basic, Pro and Unlimited', () => {
    clinicsEnabled.set(true);
    for (const tier of ['BASIC', 'PRO', 'UNLIMITED']) {
      authServiceMock.doctorchartPlanTier.set(tier);
      fixture.detectChanges();
      const links = fixture.nativeElement.querySelectorAll(
        'a[href="/scheduling/setup"], a[href="/calendar"], a[href="/scheduling/overview"]',
      );
      expect(links).toHaveLength(3);
      expect(links[0].textContent).toContain('Configurar turnos');
      expect(links[1].textContent).toContain('Agenda de turnos');
      expect(links[2].textContent).toContain('Panel de turnos');
    }
  });

  it('clears clinical navigation while no workspace is loaded', () => {
    navigation.set([]); fixture.detectChanges();
    const links = [...fixture.nativeElement.querySelectorAll('.sidebar-nav a')] as HTMLAnchorElement[];
    expect(links.map(link => link.getAttribute('href'))).toEqual(['/specialties', '/profile']);
  });

  it('should toggle collapse state', () => {
    expect(component.isCollapsed()).toBe(false);
    component.toggleCollapse();
    expect(component.isCollapsed()).toBe(true);
    component.toggleCollapse();
    expect(component.isCollapsed()).toBe(false);
  });

  it('compacts mobile navigation, closes it after selection and restores desktop preference', () => {
    const originalWidth = window.innerWidth;
    try {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
      window.dispatchEvent(new Event('resize'));
      expect(component.isCollapsed()).toBe(true);
      component.toggleCollapse();
      expect(component.isCollapsed()).toBe(false);
      component.collapseAfterNavigation();
      expect(component.isCollapsed()).toBe(true);
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
      window.dispatchEvent(new Event('resize'));
      expect(component.isCollapsed()).toBe(false);
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalWidth });
    }
  });

  it('closes the tablet menu with Escape and returns focus to the menu button', () => {
    vi.stubGlobal('innerWidth', 834);
    component.syncViewport();
    const menu = fixture.nativeElement.querySelector('.mobile-nav-toggle') as HTMLButtonElement;
    menu.click();
    fixture.detectChanges();
    expect(menu.getAttribute('aria-expanded')).toBe('true');

    const link = fixture.nativeElement.querySelector('.sidebar-nav a') as HTMLAnchorElement;
    link.focus();
    link.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(menu.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(menu);
  });

  it('offers administration without clinical navigation for a super admin', () => {
    authServiceMock.isSuperAdmin.set(true);
    fixture.detectChanges();
    const links = fixture.nativeElement.querySelectorAll('.sidebar-nav a');
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute('href')).toBe('/admin/specialties');
    expect(fixture.nativeElement.textContent).toContain('Administración');
    expect(fixture.nativeElement.textContent).not.toContain('Pacientes');
  });

  it('highlights Configurar turnos with progress when setup is incomplete and softens it once completed', () => {
    clinicsEnabled.set(true);
    const setup = TestBed.inject(TurnosSetupService);
    setup.loaded.set(true);
    fixture.detectChanges();

    const link = fixture.nativeElement.querySelector('[data-testid="sidebar-turnos-setup-link"]') as HTMLAnchorElement;
    expect(link.classList.contains('is-setup-pending')).toBe(true);
    expect(link.textContent).toContain('Empezá acá');

    // Simulate completed setup -> pending prominence softens automatically
    setup.clinics.set([
      {
        id: '10',
        name: 'Consultorio Palermo',
        modality: 'IN_PERSON',
        status: 'ACTIVE',
        country: 'Argentina',
        province: 'CABA',
        city: 'Buenos Aires',
        address: 'Av. Santa Fe 1234',
        timezone: 'America/Argentina/Buenos_Aires',
        version: '1',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ]);
    setup.applyScheduleUpdate('10', {
      clinicId: '10',
      version: '1',
      configured: true,
      slotMinutes: 30,
      minNoticeMinutes: 0,
      maxAdvanceDays: 30,
      weekly: [{ weekday: 1, ranges: [{ start: '09:00', end: '12:00', specialtyContextId: '101', slotMinutes: 30 }] }],
      exceptions: [],
    });
    authServiceMock.doctorchartPlanTier.set('BASIC');
    fixture.detectChanges();

    expect(link.classList.contains('is-setup-pending')).toBe(false);
    expect(link.textContent).not.toContain('Empezá acá');
  });

  it('does not expose the admin link to a doctor', () => {
    expect(fixture.nativeElement.querySelector('a[href="/admin/specialties"]')).toBeNull();
  });
});
