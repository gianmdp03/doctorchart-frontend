import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import {
  TurnosNavService,
  labelForTurnosUrl,
  sanitizeTurnosReturnUrl,
} from './turnos-nav.service';
import {
  WeeklyScheduleOverviewComponent,
  summarizeWeeklySchedule,
} from './weekly-schedule-overview.component';
import { Clinic, TeleconsultationSetting } from '../clinics/clinics.models';
import { ClinicSchedule } from '../schedules/schedules.models';

describe('TurnosNavService and return URL safety', () => {
  it('accepts only internal scheduling return paths and rejects external or unsafe URLs', () => {
    expect(sanitizeTurnosReturnUrl('/calendar?day=2026-11-05&modality=TELECONSULTATION')).toBe(
      '/calendar?day=2026-11-05&modality=TELECONSULTATION',
    );
    expect(sanitizeTurnosReturnUrl('/booking-publication')).toBe('/booking-publication');
    expect(sanitizeTurnosReturnUrl('/schedules?overview=1')).toBe('/schedules?overview=1');
    expect(sanitizeTurnosReturnUrl('/secretaries')).toBe('/secretaries');
    expect(sanitizeTurnosReturnUrl('/clinics/103/edit')).toBe('/clinics/103/edit');

    expect(sanitizeTurnosReturnUrl('https://evil.example/calendar')).toBeNull();
    expect(sanitizeTurnosReturnUrl('//evil.example/calendar')).toBeNull();
    expect(sanitizeTurnosReturnUrl('/patients/1')).toBeNull();
    expect(sanitizeTurnosReturnUrl('')).toBeNull();
  });

  it('derives accurate human labels and round-trips calendar state into a return URL', () => {
    expect(labelForTurnosUrl('/scheduling/overview?tab=clinics')).toBe('Panel de turnos');
    expect(labelForTurnosUrl('/booking-publication')).toBe('Reservas online');
    expect(labelForTurnosUrl('/calendar?modality=IN_PERSON')).toBe('Agenda de turnos');
    expect(labelForTurnosUrl('/schedules?overview=1')).toBe('Mapa semanal');

    const nav = new TurnosNavService();
    nav.saveCalendarState({
      date: '2026-11-02',
      selectedDay: '2026-11-04',
      view: '1',
      clinicId: '10',
      modalityFilter: 'TELECONSULTATION',
      contextFilter: '101',
      statusFilter: 'CONFIRMED',
    });
    const url = nav.calendarReturnUrl();
    expect(url).toContain('/calendar?');
    expect(url).toContain('day=2026-11-04');
    expect(url).toContain('view=1');
    expect(url).toContain('clinic=10');
    expect(url).toContain('modality=TELECONSULTATION');
    expect(url).toContain('specialty=101');
    expect(url).toContain('status=CONFIRMED');
  });
});

describe('WeeklyScheduleOverviewComponent', () => {
  const inPersonClinic: Clinic = {
    id: '10',
    name: 'Consultorio Belgrano',
    modality: 'IN_PERSON',
    status: 'ACTIVE',
    country: 'Argentina',
    province: 'CABA',
    city: 'Buenos Aires',
    address: 'Av. Cabildo 2150',
    timezone: 'America/Argentina/Buenos_Aires',
    version: '1',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
  const emptyClinic: Clinic = {
    ...inPersonClinic,
    id: '11',
    name: 'Consultorio Palermo',
  };
  const virtualClinic: Clinic = {
    ...inPersonClinic,
    id: '20',
    name: 'Teleconsulta',
    modality: 'TELECONSULTATION',
    address: '',
  };
  const teleconsultations: TeleconsultationSetting[] = [
    { specialtyContextId: '101', specialty: 'Medicina General', clinicId: '20', enabled: true },
  ];

  const schedules = new Map<string, ClinicSchedule>([
    [
      '10',
      {
        clinicId: '10',
        version: '1',
        configured: true,
        slotMinutes: 30,
        minNoticeMinutes: 0,
        maxAdvanceDays: 30,
        weekly: [
          { weekday: 1, ranges: [{ start: '09:00', end: '12:00', specialtyContextId: '101', slotMinutes: 30 }] },
          { weekday: 3, ranges: [{ start: '09:00', end: '12:00', specialtyContextId: '101', slotMinutes: 30 }] },
        ],
        exceptions: [],
      },
    ],
    [
      '11',
      {
        clinicId: '11',
        version: '1',
        configured: false,
        slotMinutes: null,
        minNoticeMinutes: 0,
        maxAdvanceDays: 30,
        weekly: [],
        exceptions: [],
      },
    ],
    [
      '20',
      {
        clinicId: '20',
        version: '1',
        configured: true,
        slotMinutes: 20,
        minNoticeMinutes: 0,
        maxAdvanceDays: 30,
        weekly: [
          { weekday: 1, ranges: [{ start: '14:00', end: '17:00', specialtyContextId: '101', slotMinutes: 20 }] },
        ],
        exceptions: [],
      },
    ],
  ]);

  it('summarizes weekly schedules concisely across matching days', () => {
    expect(summarizeWeeklySchedule(schedules.get('10'))).toEqual({
      summary: 'Lun, Mié · 09:00–12:00',
      blockCount: 2,
      daysCount: 2,
    });
    expect(summarizeWeeklySchedule(schedules.get('11'))).toEqual({
      summary: 'Sin horarios cargados',
      blockCount: 0,
      daysCount: 0,
    });
  });

  it('renders both in-person and teleconsultation blocks together, filters by modality, and flags unconfigured clinics', async () => {
    await TestBed.configureTestingModule({
      imports: [WeeklyScheduleOverviewComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(WeeklyScheduleOverviewComponent);
    fixture.componentRef.setInput('clinics', [inPersonClinic, emptyClinic, virtualClinic]);
    fixture.componentRef.setInput('teleconsultations', teleconsultations);
    fixture.componentRef.setInput('schedulesByClinic', schedules);
    fixture.componentRef.setInput('specialties', [{ id: '101', name: 'Medicina General' }]);
    fixture.componentRef.setInput('returnTo', '/schedules?overview=1');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Consultorio Belgrano');
    expect(el.textContent).toContain('Teleconsulta');
    expect(el.textContent).toContain('09:00–12:00');
    expect(el.textContent).toContain('14:00–17:00');
    expect(el.textContent).toContain('Faltan horarios habituales en:');
    expect(el.textContent).toContain('Consultorio Palermo');

    fixture.componentInstance.modalityFilter.set('TELECONSULTATION');
    fixture.detectChanges();
    expect(fixture.componentInstance.days()[0].blocks).toHaveLength(1);
    expect(fixture.componentInstance.days()[0].blocks[0].modality).toBe('TELECONSULTATION');
    expect(fixture.componentInstance.days()[2].blocks).toHaveLength(0);
  });
});
