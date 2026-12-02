import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { EncounterTemplateService } from '../../../core/services/encounter-template.service';
import { EncounterTemplatesResponse } from '../../../core/models/encounter-template.model';
import { WizardFormDefinition } from '../../../core/models/wizard-definition.model';
import { ClinicalHistoryTemplatesManagerComponent } from './clinical-history-templates-manager.component';

const baseForm: WizardFormDefinition = {
  categories: [
    {
      key: 'motivo',
      title: 'Motivo de consulta',
      enabled: true,
      fields: [
        {
          key: 'chiefComplaint',
          label: 'Motivo',
          type: 'TEXTAREA',
          required: true,
        },
      ],
    },
  ],
};

function mockResponse(count: number): EncounterTemplatesResponse {
  const templates = Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    workspaceId: 10,
    specialtyContextId: 20,
    name: i === 0 ? 'Recién nacidos' : `Plantilla ${i + 1}`,
    formDefinition: structuredClone(baseForm),
    sourceDefaultCode: i === 0 ? 'pediatrics_newborn' : null,
    selected: false, displayOrder: i,
    version: 0,
    archivedAt: null,
    createdAt: '2026-11-27T00:00:00Z',
    updatedAt: '2026-11-27T00:00:00Z',
  }));
  return {
    specialtyContextId: 20,
    specialty: { id: 1, code: 'pediatrics', name: 'Pediatría', description: null },
    templates,
    archivedTemplates: [],
    systemDefaults: [],
  };
}

describe('ClinicalHistoryTemplatesManagerComponent', () => {
  let serviceMock: {
    list: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    archive: ReturnType<typeof vi.fn>;
    restore: ReturnType<typeof vi.fn>;
    resetToDefaults: ReturnType<typeof vi.fn>;
    importDefaults: ReturnType<typeof vi.fn>;
  };
  let fixture: ComponentFixture<ClinicalHistoryTemplatesManagerComponent>;

  beforeEach(async () => {
    serviceMock = {
      list: vi.fn().mockReturnValue(of(mockResponse(1))),
      create: vi.fn(),
      update: vi.fn(),
      archive: vi.fn(),
      restore: vi.fn(),
      resetToDefaults: vi.fn(),
      importDefaults: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [ClinicalHistoryTemplatesManagerComponent],
      providers: [{ provide: EncounterTemplateService, useValue: serviceMock }],
    }).compileComponents();

    fixture = TestBed.createComponent(ClinicalHistoryTemplatesManagerComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('auto-selects base template without picker when only 1 active template exists (Caso A)', () => {
    const el: HTMLElement = fixture.nativeElement;
    const addBtn = el.querySelector('button.tm-btn-primary') as HTMLButtonElement;
    addBtn.click();
    fixture.detectChanges();

    expect(el.querySelectorAll('input[name="baseTemplate"]').length).toBe(0);
    expect(el.textContent).toContain('Se creará una copia independiente a partir de «Recién nacidos»');
  });

  it('shows base template picker when 2 or more active templates exist (Caso B)', async () => {
    serviceMock.list.mockReturnValue(of(mockResponse(2)));
    await fixture.componentInstance.loadTemplates();
    fixture.detectChanges();

    fixture.componentInstance.openCreateFlow();
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('input[name="baseTemplate"]').length).toBe(2);
    expect(el.textContent).toContain('¿Qué plantilla querés utilizar como base?');
  });

  it('creates a template from scratch when blank origin is selected', async () => {
    const created = {
      ...mockResponse(1).templates[0],
      id: 99,
      name: 'Control escolar',
      sourceDefaultCode: null,
    };
    serviceMock.create.mockReturnValue(of(created));
    serviceMock.list.mockReturnValue(of(mockResponse(2)));

    fixture.componentInstance.openCreateFlow();
    fixture.componentInstance.newTemplateName.set('Control escolar');
    fixture.componentInstance.createOrigin.set('blank');
    await fixture.componentInstance.submitCreate();

    expect(serviceMock.create).toHaveBeenCalledWith({ name: 'Control escolar', fromScratch: true });
    expect(fixture.componentInstance.mode()).toBe('editor');
  });

  it('asks for confirmation before discarding unsaved changes when closing the editor', () => {
    const template = mockResponse(1).templates[0];
    fixture.componentInstance.openEditor(template);
    fixture.detectChanges();

    fixture.componentInstance.onEditorDefinitionChange({ categories: [] });
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Tenés cambios sin guardar en esta plantilla');

    fixture.componentInstance.closeEditor();
    fixture.detectChanges();

    expect(fixture.componentInstance.mode()).toBe('editor');
    expect(el.textContent).toContain('¿Querés volver sin guardar?');

    fixture.componentInstance.closeEditor(true);
    fixture.detectChanges();

    expect(fixture.componentInstance.mode()).toBe('list');
  });

  it('restores a default preset back to factory values after inline confirmation and hides reset for custom templates', async () => {
    const res = mockResponse(2);
    const defaultTpl = res.templates[0];
    const customTpl = res.templates[1];

    fixture.componentInstance.openEditor(customTpl);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Restaurar valores por defecto');

    fixture.componentInstance.openEditor(defaultTpl);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Restaurar valores por defecto');

    const restored = { ...defaultTpl, version: 1, name: 'Recién nacidos' };
    serviceMock.resetToDefaults.mockReturnValue(of(restored));
    serviceMock.list.mockReturnValue(of({ ...res, templates: [restored, customTpl] }));

    fixture.componentInstance.requestResetEditor();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('¿Restaurar «Recién nacidos» a sus valores por defecto?');

    await fixture.componentInstance.confirmResetEditor();
    fixture.detectChanges();

    expect(serviceMock.resetToDefaults).toHaveBeenCalledWith(defaultTpl.id, defaultTpl.version);
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('Se restauró «Recién nacidos» a sus valores por defecto');
  });
});
