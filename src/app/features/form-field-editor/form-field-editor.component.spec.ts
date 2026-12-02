import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormFieldEditorComponent } from './form-field-editor.component';
import {
  WizardFormDefinition,
  WizardFormulaDefinition,
  createClinicalHistoryCategory,
  createSystemPatientProfileCategory,
} from '../../core/models/wizard-definition.model';
import { customSpecialtyFixture } from '../onboarding/testing/custom-specialty.fixture';
import { DynamicFormRendererComponent } from '../dynamic-form-renderer/dynamic-form-renderer.component';

describe('FormFieldEditorComponent canonical wizard', () => {
  let fixture: ComponentFixture<FormFieldEditorComponent>;
  let component: FormFieldEditorComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FormFieldEditorComponent, DynamicFormRendererComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(FormFieldEditorComponent);
    component = fixture.componentInstance;
  });

  function load(
    form: WizardFormDefinition,
    section: 'patientForm' | 'encounterForm' = 'encounterForm',
  ): void {
    fixture.componentRef.setInput('definition', structuredClone(form));
    fixture.componentRef.setInput('section', section);
    fixture.detectChanges();
  }

  it('allows each specialty to rename, disable, remove and restore clinical history', () => {
    const category = createClinicalHistoryCategory();
    load({ categories: [category] });
    expect(component.allFields().every(field => !field.system)).toBe(true);
    component.renameCategory(category.key, 'Antecedentes propios');
    expect(component.categories()[0].title).toBe('Antecedentes propios');
    component.toggleCategory(category.key);
    expect(component.categories()[0].enabled).toBe(false);
    component.toggleCategory(category.key);
    component.deleteField(category.key, 'sys_allergies');
    expect(component.allFields().some(field => field.key === 'sys_allergies')).toBe(false);
    component.openField(category.key);
    expect(component.fieldDraft()).not.toBeNull();
    component.closeField();
    component.deleteCategory(category.key);
    expect(component.categories()).toHaveLength(0);
    load({ categories: [createClinicalHistoryCategory()] });
    expect(component.allFields().some(field => field.key === 'sys_allergies')).toBe(true);
  });

  it('offers existing pediatric wizards the optional intake category without adding it automatically', () => {
    fixture.componentRef.setInput('offerClinicalHistory', true);
    load({ categories: [createSystemPatientProfileCategory()] }, 'patientForm');
    expect(component.categories().map(category => category.key)).toEqual(['sys_patient_profile']);
    component.addClinicalHistory();
    expect(component.canAddClinicalHistory()).toBe(false);
    expect(component.categories()[1]).toEqual(createClinicalHistoryCategory());
    component.deleteCategory('sys_clinical_history');
    expect(component.canAddClinicalHistory()).toBe(true);
  });

  it('renders the backend contract fixture with arbitrary category keys and no injected defaults', () => {
    load(customSpecialtyFixture.definition.encounterForm);
    expect(component.categories().map((c) => c.key)).toEqual(['new_encounter_category']);
    expect(component.allFields()).toEqual(
      customSpecialtyFixture.definition.encounterForm.categories[0].fields,
    );
    expect(fixture.nativeElement.textContent).toContain('Consulta inédita');
    expect(fixture.nativeElement.querySelectorAll('.field-card')).toHaveLength(4);
    expect(fixture.nativeElement.querySelector('input[type=date]')).toBeNull();
  });
  it('adds a category and field through their actual buttons, then cancels a local edit', () => {
    load({ categories: [] });
    const click = (label: string) => {
      const button = (
        Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[]
      ).find((item) => item.textContent?.trim() === label);
      expect(button, label).toBeTruthy();
      button!.click();
      fixture.detectChanges();
    };
    component.newCategoryTitle.set('Categoría de ensayo');
    click('Agregar categoría');
    expect(component.categories()).toHaveLength(1);
    click('Agregar campo');
    component.updateDraft({ label: 'Campo de ensayo', type: 'TEXT' });
    fixture.detectChanges();
    click('Aplicar campo');
    expect(component.categories()[0].fields[0].label).toBe('Campo de ensayo');
    click('Editar');
    component.updateDraft({ label: 'Cambio descartado' });
    click('Cancelar');
    expect(component.categories()[0].fields[0].label).toBe('Campo de ensayo');
    expect(component.fieldDraft()).toBeNull();
  });
  it('hides legacy position while keeping the clinical measurements editable', () => {
    load({
      categories: [
        {
          key: 'reason',
          title: 'Motivo de consulta',
          enabled: true,
          fields: [
            { key: 'notes', label: 'Motivo', type: 'TEXT', required: false },
            { key: 'heightMeasurementMode', label: 'Posición anterior', type: 'TEXT', required: false },
          ],
        },
        {
          key: 'measurements',
          title: 'Mediciones',
          enabled: true,
          fields: [
            { key: 'heightCm', label: 'Talla', type: 'NUMBER', required: false },
            { key: 'weightKg', label: 'Peso', type: 'NUMBER', required: false },
          ],
        },
      ],
    });
    const modeCard = () =>
      (fixture.nativeElement as HTMLElement).querySelector('[data-field-key="heightMeasurementMode"]');
    expect(modeCard()).toBeNull();
    expect(component.categories()[0].fields.map((field) => field.key)).toEqual(['notes']);

    component.selectCategory('measurements');
    fixture.detectChanges();
    const fields = component.selectedCategory()!.fields;
    expect(fields.map((field) => field.key)).toEqual(['heightCm', 'weightKg']);
    expect(modeCard()).toBeNull();
    component.deleteField('measurements', 'heightCm');
    fixture.detectChanges();
    expect(modeCard()).toBeNull();
    expect(component.selectedCategory()!.fields.map((field) => field.key)).toEqual(['weightKg']);
  });

  it('renames, reorders, disables and deletes any category without changing its identity', () => {
    load(customSpecialtyFixture.definition.encounterForm);
    component.newCategoryTitle.set('Categoría nueva');
    component.addCategory();
    const key = component.categories()[1].key;
    component.renameCategory(key, 'Nombre modificado');
    component.moveCategory(key, -1);
    component.toggleCategory(key);
    expect(component.categories()[0]).toMatchObject({
      key,
      title: 'Nombre modificado',
      enabled: false,
    });
    component.deleteCategory('new_encounter_category');
    expect(component.categories().map((c) => c.key)).toEqual([key]);
    component.deleteCategory(key);
    expect(component.categories()).toEqual([]);
  });

  it('keeps disabled categories and empty forms reachable and editable', () => {
    load({
      categories: [{ key: 'disabled_xyz', title: 'Desactivada', enabled: false, fields: [] }],
    });
    component.openField('disabled_xyz');
    component.updateDraft({ label: 'Dato opcional' });
    component.saveField();
    expect(component.categories()[0].fields[0].label).toBe('Dato opcional');
    component.toggleCategory('disabled_xyz');
    expect(component.categories()[0].enabled).toBe(true);
    component.deleteCategory('disabled_xyz');
    component.newCategoryTitle.set('Otra categoría');
    component.addCategory();
    expect(component.selectedCategory()?.title).toBe('Otra categoría');
  });

  it('preserves local selection of a disabled category when the parent echoes edits with an unchanged step', () => {
    const form: WizardFormDefinition = {
      categories: [
        { key: 'active_a', title: 'A', enabled: true, fields: [] },
        { key: 'disabled_b', title: 'B', enabled: false, fields: [] },
      ],
    };
    fixture.componentRef.setInput('selectedCategoryKey', 'active_a');
    load(form);
    component.selectCategory('disabled_b');
    component.renameCategory('disabled_b', 'B modificada');
    fixture.componentRef.setInput('definition', structuredClone(component.working()));
    fixture.detectChanges();
    expect(component.selectedCategory()?.key).toBe('disabled_b');
    fixture.componentRef.setInput('selectedCategoryKey', 'disabled_b');
    fixture.detectChanges();
    fixture.componentRef.setInput('selectedCategoryKey', 'active_a');
    fixture.detectChanges();
    expect(component.selectedCategory()?.key).toBe('active_a');
  });

  it('preserves keys on label edits and reorders while emitting independent canonical values', () => {
    const incoming = structuredClone(customSpecialtyFixture.definition.encounterForm);
    const output = vi.spyOn(component.definitionChange, 'emit');
    load(incoming);
    component.openField('new_encounter_category', 'notes');
    component.updateDraft({ label: 'Comentarios', placeholder: 'Texto de ayuda', required: true });
    component.saveField();
    component.moveField('new_encounter_category', 'notes', -1);
    const updated = component.allFields().find((f) => f.key === 'notes');
    expect(updated).toMatchObject({
      label: 'Comentarios',
      placeholder: 'Texto de ayuda',
      required: true,
      type: 'TEXTAREA',
    });
    expect(incoming).toEqual(customSpecialtyFixture.definition.encounterForm);
    const emitted = output.mock.calls.at(-1)![0];
    emitted.categories[0].title = 'Mutación externa';
    expect(component.categories()[0].title).toBe('Consulta inédita');
    expect(Object.keys(output.mock.calls[0][0])).toEqual(['categories']);
  });

  it('generates unique field keys across all categories including disabled categories', () => {
    load({
      categories: [
        {
          key: 'off',
          title: 'Inactiva',
          enabled: false,
          fields: [{ key: 'Dato', label: 'Dato', type: 'TEXT', required: false }],
        },
        { key: 'on', title: 'Activa', enabled: true, fields: [] },
      ],
    });
    component.openField('on');
    component.updateDraft({ label: 'Dato' });
    component.saveField();
    expect(component.allFields().map((f) => f.key)).toEqual(['Dato', 'Dato_2']);
    component.duplicateField('off', 'Dato');
    expect(new Set(component.allFields().map((f) => f.key)).size).toBe(3);
    component.newCategoryTitle.set('123 ' + 'á'.repeat(145));
    component.addCategory();
    expect(component.categories().at(-1)!.key).toMatch(/^[A-Za-z][A-Za-z0-9_-]{0,79}$/);
  });

  it('creates a new field identity when changing its type and strips incompatible properties', () => {
    load({
      categories: [
        {
          key: 'any',
          title: 'Categoría',
          enabled: true,
          fields: [
            {
              key: 'existingNumber',
              label: 'Medición',
              type: 'NUMBER',
              required: false,
              unit: 'kg',
              minimum: 0,
              maximum: 100,
            },
          ],
        },
      ],
    });
    component.openField('any', 'existingNumber');
    component.setType('TEXT');
    component.saveField();
    expect(component.allFields()[0].key).not.toBe('existingNumber');
    expect(component.allFields()[0]).toMatchObject({ label: 'Medición', type: 'TEXT' });
    expect(component.allFields()[0]).not.toHaveProperty('unit');
    expect(component.allFields()[0]).not.toHaveProperty('minimum');
  });

  it('blocks removing or replacing a field still used by a formula', () => {
    load(customSpecialtyFixture.definition.encounterForm);
    component.deleteField('new_encounter_category', 'readingA');
    expect(component.allFields().some((f) => f.key === 'readingA')).toBe(true);
    expect(component.error()).toContain('cálculo');
    component.openField('new_encounter_category', 'readingA');
    component.setType('TEXT');
    component.saveField();
    expect(component.editTarget()).not.toBeNull();
    expect(component.allFields().find((f) => f.key === 'readingA')?.type).toBe('NUMBER');
    component.closeField();
    component.deleteField('new_encounter_category', 'result');
    component.deleteField('new_encounter_category', 'readingA');
    expect(component.allFields().some((f) => f.key === 'readingA')).toBe(false);
  });

  it('adds a custom field to Datos Personales through the category button', () => {
    const profile = createSystemPatientProfileCategory();
    load({ categories: [profile] }, 'patientForm');
    const host = fixture.nativeElement as HTMLElement;
    const change = vi.fn();
    component.definitionChange.subscribe(change);

    const add = Array.from(host.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Agregar campo',
    );
    expect(add?.disabled).toBe(false);
    add!.click();
    fixture.detectChanges();

    component.updateDraft({ label: 'Ocupación' });
    fixture.detectChanges();
    const apply = Array.from(host.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Aplicar campo',
    );
    expect(apply?.disabled).toBe(false);
    apply!.click();
    fixture.detectChanges();

    const occupation = { key: 'Ocupacion', label: 'Ocupación', type: 'TEXT', required: false };
    expect(change).toHaveBeenCalledWith({
      categories: [{ ...profile, fields: [...profile.fields, occupation] }],
    });
    expect(host.querySelector('[data-field-key="Ocupacion"]')?.textContent).toContain('Ocupación');
  });

  it('prevents modifying or deleting locked system category and fields', () => {
    const sysForm: WizardFormDefinition = {
      categories: [
        {
          key: 'sys_patient_profile',
          title: 'Datos Personales',
          enabled: true,
          system: true,
          fields: [
            { key: 'sys_firstName', label: 'Nombre', type: 'TEXT', required: true, system: true },
            { key: 'sys_lastName', label: 'Apellido', type: 'TEXT', required: true, system: true },
            {
              key: 'sys_dni',
              label: 'Documento / DNI',
              type: 'TEXT',
              required: true,
              system: true,
            },
            {
              key: 'sys_dob',
              label: 'Fecha de nacimiento',
              type: 'DATE',
              required: true,
              system: true,
            },
            {
              key: 'sys_sex',
              label: 'Sexo biológico',
              type: 'SELECT',
              required: true,
              system: true,
              options: [{ value: 'MALE', label: 'M' }],
            },
            { key: 'sys_phone', label: 'Teléfono', type: 'TEXT', required: false, system: true },
            { key: 'sys_email', label: 'Correo', type: 'TEXT', required: false, system: true },
            {
              key: 'sys_insurance',
              label: 'Obra Social',
              type: 'TEXT',
              required: false,
              system: true,
            },
          ],
        },
      ],
    };
    load(sysForm, 'patientForm');
    const original = structuredClone(component.working());
    component.renameCategory('sys_patient_profile', 'Nuevo Nombre');
    expect(component.categories()[0].title).toBe('Datos Personales');
    component.toggleCategory('sys_patient_profile');
    expect(component.categories()[0].enabled).toBe(true);
    component.deleteCategory('sys_patient_profile');
    expect(component.categories()[0].key).toBe('sys_patient_profile');
    component.deleteField('sys_patient_profile', 'sys_firstName');
    expect(component.allFields().some((f) => f.key === 'sys_firstName')).toBe(true);
    component.openField('sys_patient_profile', 'sys_firstName');
    expect(component.fieldDraft()).toBeNull();
    component.moveField('sys_patient_profile', 'sys_firstName', 1);
    expect(component.allFields()[0].key).toBe('sys_firstName');
    component.duplicateField('sys_patient_profile', 'sys_firstName');
    expect(component.allFields().filter((f) => f.key.startsWith('sys_firstName'))).toHaveLength(1);
    expect(component.working()).toEqual(original);
  });

  it('enforces measurement units and numeric bounds on custom fields', () => {
    load({ categories: [{ key: 'measurements', title: 'Mediciones', enabled: true, fields: [] }] });
    component.openField('measurements');
    component.updateDraft({ label: 'Peso' });
    component.setType('NUMBER');
    component.updateDraft({ unit: 'kg', minimum: 20, maximum: 10 });
    component.saveField();
    expect(component.error()).toContain('mínimo');
    component.updateDraft({ maximum: 40 });
    component.saveField();
    expect(component.allFields()[0]).toMatchObject({ unit: 'kg', minimum: 20, maximum: 40 });
  });

  it('automatically validates a numeric column created in a new family category', () => {
    load({ categories: [] }, 'patientForm');
    component.newCategoryTitle.set('Datos familiares');
    component.addCategory();
    const category = component.categories()[0];
    component.openField(category.key);
    component.updateDraft({ label: 'Cantidad de familiares', required: true });
    component.setType('NUMBER');
    component.setNumberProperty('minimum', '0');
    component.setNumberProperty('maximum', '20');
    expect(component.draftValidationError()).toBeNull();
    component.saveField();
    const definition = component.working(),
      field = definition.categories[0].fields[0];
    const renderer = TestBed.createComponent(DynamicFormRendererComponent);
    renderer.componentRef.setInput('showErrors', true);
    renderer.componentRef.setInput('definition', structuredClone(definition));
    renderer.detectChanges();
    expect(renderer.componentInstance.formValid()).toBe(false);
    expect(renderer.nativeElement.textContent).toContain('Completá este campo.');
    renderer.componentInstance.setNumberValue(field, 'familia');
    renderer.detectChanges();
    expect(renderer.nativeElement.textContent).toContain('Ingresá un número válido.');
    renderer.componentInstance.setNumberValue(field, '21');
    renderer.detectChanges();
    expect(renderer.nativeElement.textContent).toContain('El valor máximo es 20.');
    renderer.componentInstance.setNumberValue(field, '0');
    renderer.detectChanges();
    expect(renderer.componentInstance.formValid()).toBe(true);
    expect(renderer.nativeElement.querySelector('.field-error')).toBeNull();
    renderer.destroy();
  });

  it('reveals draft errors after applying and clears them when corrected', () => {
    load({ categories: [{ key: 'family', title: 'Familia', enabled: true, fields: [] }] });
    component.openField('family');
    component.updateDraft({ label: 'Dato' });
    component.setType('NUMBER');
    component.setNumberProperty('minimum', 'abc');
    fixture.detectChanges();
    expect(component.numericInputs()['minimum']).toBe('abc');
    expect(component.draftError('minimum')).toContain('número válido');
    expect(fixture.nativeElement.querySelector('.field-error')).toBeNull();
    expect(fixture.nativeElement.querySelector('.field-page-actions .primary').disabled).toBe(
      false,
    );
    component.saveField();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.field-error')?.textContent).toContain(
      'número válido',
    );
    component.setNumberProperty('minimum', '0');
    component.setNumberProperty('maximum', '-1');
    fixture.detectChanges();
    expect(component.draftError('maximum')).toContain('mínimo');
    component.setNumberProperty('maximum', '20');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.field-page-actions .primary').disabled).toBe(
      false,
    );
  });

  it('requires distinct option values and preserves labels independently', () => {
    load({ categories: [{ key: 'choices', title: 'Opciones', enabled: true, fields: [] }] });
    component.openField('choices');
    component.updateDraft({ label: 'Grupo' });
    component.setType('SELECT');
    component.saveField();
    expect(component.error()).toContain('opción');
    component.addOption();
    component.updateOption(0, 'label', 'Grupo A');
    component.updateOption(0, 'value', 'a');
    component.addOption();
    component.updateOption(1, 'label', 'Otra etiqueta');
    component.updateOption(1, 'value', 'a');
    component.saveField();
    expect(component.error()).toContain('repetirse');
    component.updateOption(1, 'value', 'b');
    component.saveField();
    expect(component.allFields()[0].options).toEqual([
      { label: 'Grupo A', value: 'a' },
      { label: 'Otra etiqueta', value: 'b' },
    ]);
  });

  it('rejects visibility cycles and dangling references while retaining false conditions', () => {
    load({
      categories: [
        {
          key: 'conditions',
          title: 'Condiciones',
          enabled: true,
          fields: [
            { key: 'a', label: 'A', type: 'BOOLEAN', required: false },
            {
              key: 'b',
              label: 'B',
              type: 'BOOLEAN',
              required: false,
              visibleWhen: { fieldKey: 'a', equals: false },
            },
          ],
        },
      ],
    });
    component.openField('conditions', 'a');
    component.setVisibility('b');
    component.saveField();
    expect(component.error()).toContain('ciclo');
    component.closeField();
    component.deleteField('conditions', 'a');
    expect(component.allFields()).toHaveLength(2);
    component.openField('conditions', 'b');
    component.setVisibility('a');
    component.setVisibilityValue(false);
    component.saveField();
    expect(component.allFields()[1].visibleWhen).toEqual({ fieldKey: 'a', equals: false });
  });

  const formulas: WizardFormulaDefinition[] = [
    {
      kind: 'IMC',
      inputs: { weightKg: { fieldKey: 'readingA' }, heightCm: { fieldKey: 'readingB' } },
    },
    {
      kind: 'BSA',
      inputs: { weightKg: { fieldKey: 'readingA' }, heightCm: { fieldKey: 'readingB' } },
    },
    {
      kind: 'TFGE',
      inputs: {
        creatinineMgDl: { fieldKey: 'readingA' },
        ageYears: { context: 'patient.ageYears' },
        gender: { context: 'patient.gender' },
      },
    },
    {
      kind: 'COCKCROFT',
      inputs: {
        creatinineMgDl: { fieldKey: 'readingA' },
        weightKg: { fieldKey: 'readingB' },
        ageYears: { context: 'patient.ageYears' },
        gender: { context: 'patient.gender' },
      },
    },
    {
      kind: 'CALCIO_CORREGIDO',
      inputs: {
        serumCalciumMgDl: { fieldKey: 'readingA' },
        serumAlbuminGDl: { fieldKey: 'readingB' },
      },
    },
    {
      kind: 'CUSTOM',
      operation: 'DIVIDE',
      inputs: { a: { fieldKey: 'readingA' }, b: { constant: 0 } },
    },
  ];
  it.each(formulas)(
    'saves $kind with exact explicit operands and canonical wire shape',
    (formula) => {
      load(customSpecialtyFixture.definition.encounterForm);
      component.openField('new_encounter_category', 'result');
      component.setFormulaKind(formula.kind);
      for (const [name, operand] of Object.entries(formula.inputs)) {
        if (operand.fieldKey) component.setOperand(name, 'field:' + operand.fieldKey);
        else if (operand.context) component.setOperand(name, 'context:' + operand.context);
        else component.setOperand(name, 'constant', operand.constant);
      }
      if (formula.operation) component.setOperation(formula.operation);
      component.saveField();
      const saved = component.allFields().find((f) => f.key === 'result')!;
      expect(saved.formula).toEqual(formula);
      expect(saved.required).toBe(false);
      expect(saved).not.toHaveProperty('formulaType');
      expect(saved).not.toHaveProperty('formulaVariableA');
      expect(component.formulaKinds.map((k) => k.value)).not.toContain('CHADS_VASC');
    },
  );

  it('rejects absent or chained formula inputs and never offers formula fields as operands', () => {
    load(customSpecialtyFixture.definition.encounterForm);
    component.openField('new_encounter_category', 'result');
    component.setFormulaKind('IMC');
    component.saveField();
    expect(component.error()).toContain('entradas');
    expect(component.operandChoices('weightKg').some((c) => c.value === 'field:result')).toBe(
      false,
    );
    component.setOperand('weightKg', 'field:result');
    component.setOperand('heightCm', 'field:readingB');
    component.saveField();
    expect(component.error()).toContain('numéricos');
    expect(component.operandChoices('gender').some((c) => c.value === 'constant')).toBe(false);
    component.setFormulaKind('CUSTOM');
    component.setOperand('a', 'field:readingA');
    component.setOperand('b', 'constant', null);
    component.saveField();
    expect(component.error()).toContain('constante');
  });

  it('blocks every mutation while readonly', () => {
    load(customSpecialtyFixture.definition.encounterForm);
    fixture.componentRef.setInput('readonly', true);
    fixture.detectChanges();
    const original = structuredClone(component.working());
    const output = vi.spyOn(component.definitionChange, 'emit');
    component.newCategoryTitle.set('No permitido');
    component.addCategory();
    component.renameCategory('new_encounter_category', 'Otro');
    component.toggleCategory('new_encounter_category');
    component.deleteCategory('new_encounter_category');
    component.moveField('new_encounter_category', 'readingA', 1);
    component.deleteField('new_encounter_category', 'notes');
    component.duplicateField('new_encounter_category', 'notes');
    component.openField('new_encounter_category', 'notes');
    expect(component.fieldDraft()).toBeNull();
    expect(component.working()).toEqual(original);
    expect(output).not.toHaveBeenCalled();
  });
  it('opens category and field creation without errors and validates only on apply', () => {
    load({ categories: [{ key: 'family', title: 'Familia', enabled: true, fields: [] }] });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.field-error')).toBeNull();
    component.addCategory();
    fixture.detectChanges();
    expect(component.categoryAttempted()).toBe(true);
    component.newCategoryTitle.set('Nueva');
    component.addCategory();
    fixture.detectChanges();
    expect(component.categoryAttempted()).toBe(false);
    component.openField('family');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.field-error')).toBeNull();
    component.saveField();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.field-error')).not.toBeNull();
    component.closeField();
    component.openField('family');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.field-error')).toBeNull();
  });

  it('warns with exact encounter template buttons when warnChartFields is enabled on a default preset', () => {
    fixture.componentRef.setInput('section', 'encounterForm');
    fixture.componentRef.setInput('warnChartFields', true);
    fixture.componentRef.setInput('hasSystemDefault', true);
    load({
      categories: [
        {
          key: 'measurements',
          title: 'Antropometría',
          enabled: true,
          fields: [
            { key: 'weightKg', label: 'Peso', type: 'NUMBER', required: false },
            { key: 'heightCm', label: 'Talla', type: 'NUMBER', required: false },
          ],
        },
      ],
    });
    component.deleteField('measurements', 'weightKg');
    fixture.detectChanges();

    const banner = fixture.nativeElement.querySelector('.chart-warning-banner');
    expect(banner?.textContent).toContain('Peso');
    expect(banner?.textContent).toContain('Restaurar valores por defecto');
    expect(banner?.textContent).toContain('Confirmar restauración');
    expect(banner?.textContent).not.toContain('Restablecer valores iniciales');
    expect(component.allFields().some((f) => f.key === 'weightKg')).toBe(true);

    component.cancelChartWarning();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.chart-warning-banner')).toBeNull();
    expect(component.allFields().some((f) => f.key === 'weightKg')).toBe(true);

    component.deleteField('measurements', 'weightKg');
    fixture.detectChanges();
    component.confirmChartWarning();
    fixture.detectChanges();
    expect(component.allFields().some((f) => f.key === 'weightKg')).toBe(false);

    component.toggleCategory('measurements');
    fixture.detectChanges();
    const toggleBanner = fixture.nativeElement.querySelector('.chart-warning-banner');
    expect(toggleBanner?.textContent).toContain('Talla');
    expect(toggleBanner?.textContent).toContain('Inactiva');
    expect(toggleBanner?.textContent).toContain('Restaurar valores por defecto');
    expect(component.categories()[0].enabled).toBe(true);
    component.confirmChartWarning();
    fixture.detectChanges();
    expect(component.categories()[0].enabled).toBe(false);
  });

  it('warns accurately on custom encounter templates without referencing a non-existent reset button', () => {
    fixture.componentRef.setInput('section', 'encounterForm');
    fixture.componentRef.setInput('warnChartFields', true);
    fixture.componentRef.setInput('hasSystemDefault', false);
    load({
      categories: [
        {
          key: 'measurements',
          title: 'Antropometría',
          enabled: true,
          fields: [
            { key: 'heightCm', label: 'Talla', type: 'NUMBER', required: false },
          ],
        },
      ],
    });

    component.deleteField('measurements', 'heightCm');
    fixture.detectChanges();

    const banner = fixture.nativeElement.querySelector('.chart-warning-banner');
    expect(banner?.textContent).toContain('Campos para curvas de crecimiento');
    expect(banner?.textContent).not.toContain('Restablecer valores iniciales');
    expect(banner?.textContent).not.toContain('Restaurar valores por defecto');
  });

  it('shows chart badge, trims trailing underscores in uniqueKey, and restores missing chart fields in 1 click', () => {
    fixture.componentRef.setInput('section', 'encounterForm');
    fixture.componentRef.setInput('warnChartFields', true);
    fixture.componentRef.setInput('hasSystemDefault', false);
    load({
      categories: [
        {
          key: 'measurements',
          title: 'Antropometría',
          enabled: true,
          fields: [{ key: 'weightKg', label: 'Peso', type: 'NUMBER', required: false }],
        },
      ],
    });

    expect(fixture.nativeElement.textContent).toContain('Alimenta curvas');
    expect(component.missingEncounterChartFields().map((item) => item.slot)).toEqual(['height', 'head']);

    component.addCanonicalChartField('height');
    fixture.detectChanges();
    expect(component.allFields().some((f) => f.key === 'heightCm' && f.type === 'NUMBER')).toBe(true);
    expect(component.missingEncounterChartFields().map((item) => item.slot)).toEqual(['head']);

    component.openField('measurements', null);
    component.updateDraft({ label: 'Peso (kg)' });
    component.setType('NUMBER');
    component.saveField();
    expect(component.allFields().some((f) => f.key === 'Peso_kg')).toBe(true);
  });

  it('warns with exact patientForm reset buttons for perinatal and birth growth fields', () => {
    fixture.componentRef.setInput('warnChartFields', true);
    load(
      {
        categories: [
          {
            key: 'perinatal_history',
            title: 'Antecedentes perinatales',
            enabled: true,
            fields: [
              { key: 'gestationalAgeWeeks', label: 'Edad gestacional (EG)', type: 'NUMBER', required: false },
              { key: 'patient.birthMeasurements.weightKg', label: 'Peso al nacer', type: 'NUMBER', required: false },
            ],
          },
        ],
      },
      'patientForm',
    );

    component.deleteField('perinatal_history', 'gestationalAgeWeeks');
    fixture.detectChanges();

    const deleteBanner = fixture.nativeElement.querySelector('.chart-warning-banner');
    expect(deleteBanner?.textContent).toContain('Edad gestacional (EG)');
    expect(deleteBanner?.textContent).toContain('Restablecer valores iniciales');
    expect(deleteBanner?.textContent).toContain('Restablecer el borrador');
    expect(deleteBanner?.textContent).not.toContain('Restaurar valores por defecto');
    expect(deleteBanner?.textContent).not.toContain('próximas consultas');

    component.cancelChartWarning();
    component.deleteCategory('perinatal_history');
    fixture.detectChanges();
    const deleteCategoryBanner = fixture.nativeElement.querySelector('.chart-warning-banner');
    expect(deleteCategoryBanner?.textContent).toContain('Peso al nacer');
    expect(deleteCategoryBanner?.textContent).toContain('Restablecer valores iniciales');

    component.cancelChartWarning();
    component.toggleCategory('perinatal_history');
    fixture.detectChanges();
    const toggleBanner = fixture.nativeElement.querySelector('.chart-warning-banner');
    expect(toggleBanner?.textContent).toContain('Inactiva');
  });

  it('warns before changing a chart-feeding field away from numeric type', () => {
    fixture.componentRef.setInput('warnChartFields', true);
    load(
      {
        categories: [
          {
            key: 'perinatal_history',
            title: 'Antecedentes perinatales',
            enabled: true,
            fields: [
              { key: 'birthWeightGrams', label: 'Peso al nacer', type: 'NUMBER', required: false },
            ],
          },
        ],
      },
      'patientForm',
    );

    component.openField('perinatal_history', 'birthWeightGrams');
    component.setType('TEXT');
    component.saveField();
    fixture.detectChanges();

    const banner = fixture.nativeElement.querySelector('.chart-warning-banner');
    expect(banner?.textContent).toContain('tipo por uno distinto de número');
    expect(banner?.textContent).toContain('Restablecer valores iniciales');
    expect(component.allFields()[0].key).toBe('birthWeightGrams');
    expect(component.allFields()[0].type).toBe('NUMBER');

    component.confirmChartWarning();
    fixture.detectChanges();
    expect(component.fieldDraft()).toBeNull();
    expect(component.allFields()[0].type).toBe('TEXT');
  });
});
