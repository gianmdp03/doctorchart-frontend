import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { ConnectedPosition, OverlayModule } from '@angular/cdk/overlay';

export interface SearchableSelectOption {
  readonly value: string;
  readonly label: string;
  readonly group?: string;
  readonly disabled?: boolean;
  readonly keywords?: string;
}

interface RenderItem {
  readonly value: string | null;
  readonly label: string;
  readonly group?: string;
  readonly disabled: boolean;
  readonly isEmptyOption: boolean;
}

const DEFAULT_RENDER_CAP = 150;
let nextSearchableSelectId = 0;

export function normalizeSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const PANEL_POSITIONS: ConnectedPosition[] = [
  { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 6 },
  { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -6 },
  { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 6 },
  { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -6 },
];

@Component({
  selector: 'app-searchable-select',
  imports: [OverlayModule],
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: SearchableSelectComponent, multi: true },
  ],
  templateUrl: './searchable-select.component.html',
  styleUrl: './searchable-select.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.is-invalid]': 'invalid()',
    '[class.is-disabled]': 'isDisabled()',
    '[class.is-open]': 'isOpen()',
  },
})
export class SearchableSelectComponent implements ControlValueAccessor {
  readonly options = input.required<readonly SearchableSelectOption[]>();
  readonly value = input<string | null | undefined>(undefined);
  readonly placeholder = input('Seleccioná una opción');
  readonly emptyOptionLabel = input<string | null>(null);
  readonly emptyValue = input<string | null>('');
  readonly searchPlaceholder = input('Buscar…');
  readonly emptyResultsText = input('No se encontraron coincidencias');
  readonly inputId = input<string | null>(null);
  readonly ariaLabel = input<string | null>(null);
  readonly ariaLabelledBy = input<string | null>(null);
  readonly ariaDescribedBy = input<string | null>(null);
  readonly ariaRequired = input(false);
  readonly invalid = input(false);
  readonly selectDisabled = input(false);
  readonly searchable = input(true);
  readonly searchThreshold = input(0);

  readonly valueChange = output<string | null>();
  readonly opened = output<void>();

  private readonly triggerButton = viewChild<ElementRef<HTMLButtonElement>>('triggerButton');
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');
  private readonly listContainer = viewChild<ElementRef<HTMLDivElement>>('listContainer');

  private readonly generatedId = 'dc-select-' + nextSearchableSelectId++;
  readonly fieldId = computed(() => this.inputId() || this.generatedId);
  readonly listboxId = computed(() => this.fieldId() + '-listbox');
  readonly panelPositions = PANEL_POSITIONS;

  private readonly cvaDisabled = signal(false);
  readonly isDisabled = computed(() => this.selectDisabled() || this.cvaDisabled());
  readonly currentValue = signal<string | null>('');
  readonly isOpen = signal(false);
  readonly query = signal('');
  readonly activeIndex = signal(-1);
  readonly showAllItems = signal(false);
  readonly panelMinWidth = signal(220);

  readonly showSearch = computed(
    () => this.searchable() && this.options().length >= this.searchThreshold(),
  );

  readonly selectedLabel = computed(() => {
    const val = this.currentValue();
    if (val !== null && val !== '') {
      const match = this.options().find(option => option.value === val);
      if (match) return match.label;
    }
    const emptyLabel = this.emptyOptionLabel();
    if (emptyLabel !== null && (val === this.emptyValue() || val === '' || val === null)) {
      return emptyLabel;
    }
    return this.placeholder();
  });

  readonly isPlaceholderShown = computed(() => {
    const val = this.currentValue();
    if (val === null || val === '') return true;
    return !this.options().some(option => option.value === val);
  });

  readonly filteredItems = computed<readonly RenderItem[]>(() => {
    const rawQuery = this.query();
    const normalizedQuery = normalizeSearchText(rawQuery);
    const emptyLabel = this.emptyOptionLabel();
    const emptyVal = this.emptyValue();
    const opts = this.options();

    const items: RenderItem[] = [];

    if (!normalizedQuery) {
      if (emptyLabel !== null) {
        items.push({
          value: emptyVal,
          label: emptyLabel,
          disabled: false,
          isEmptyOption: true,
        });
      }
      for (const opt of opts) {
        items.push({
          value: opt.value,
          label: opt.label,
          group: opt.group,
          disabled: !!opt.disabled,
          isEmptyOption: false,
        });
      }
      return items;
    }

    const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
    const hasGroups = opts.some(opt => !!opt.group);

    if (emptyLabel !== null) {
      const normEmpty = normalizeSearchText(emptyLabel);
      if (tokens.every(token => normEmpty.includes(token))) {
        items.push({
          value: emptyVal,
          label: emptyLabel,
          disabled: false,
          isEmptyOption: true,
        });
      }
    }

    const prefixMatches: RenderItem[] = [];
    const wordMatches: RenderItem[] = [];
    const substringMatches: RenderItem[] = [];

    for (const opt of opts) {
      const normLabel = normalizeSearchText(opt.label);
      const searchableTarget = opt.keywords || opt.group
        ? `${normLabel} ${normalizeSearchText(opt.group ?? '')} ${normalizeSearchText(opt.keywords ?? '')}`
        : normLabel;

      if (!tokens.every(token => searchableTarget.includes(token))) {
        continue;
      }

      const item: RenderItem = {
        value: opt.value,
        label: opt.label,
        group: opt.group,
        disabled: !!opt.disabled,
        isEmptyOption: false,
      };

      if (hasGroups) {
        prefixMatches.push(item);
      } else if (normLabel.startsWith(normalizedQuery)) {
        prefixMatches.push(item);
      } else if (normLabel.includes(' ' + normalizedQuery)) {
        wordMatches.push(item);
      } else {
        substringMatches.push(item);
      }
    }

    return [...items, ...prefixMatches, ...wordMatches, ...substringMatches];
  });

  readonly visibleItems = computed<readonly RenderItem[]>(() => {
    const all = this.filteredItems();
    if (this.showAllItems() || all.length <= DEFAULT_RENDER_CAP) {
      return all;
    }
    return all.slice(0, DEFAULT_RENDER_CAP);
  });

  readonly hasMoreHidden = computed(
    () => this.filteredItems().length > this.visibleItems().length,
  );

  readonly activeOptionId = computed(() => {
    const idx = this.activeIndex();
    return idx >= 0 && idx < this.visibleItems().length
      ? `${this.listboxId()}-opt-${idx}`
      : null;
  });

  private onChange: (value: string | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  constructor() {
    effect(() => {
      const external = this.value();
      if (external !== undefined) {
        this.currentValue.set(external);
      }
    });

    effect(() => {
      if (this.isDisabled() && this.isOpen()) {
        this.isOpen.set(false);
      }
    });
  }

  writeValue(value: string | null): void {
    this.currentValue.set(value ?? '');
  }

  registerOnChange(fn: (value: string | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.cvaDisabled.set(isDisabled);
    if (isDisabled) {
      this.isOpen.set(false);
    }
  }

  toggle(): void {
    if (this.isOpen()) {
      this.close(true);
    } else {
      this.open();
    }
  }

  open(initialQuery = ''): void {
    if (this.isDisabled() || this.isOpen()) return;
    const triggerEl = this.triggerButton()?.nativeElement;
    if (triggerEl) {
      this.panelMinWidth.set(Math.max(220, Math.round(triggerEl.getBoundingClientRect().width)));
    }
    this.query.set(initialQuery);
    this.showAllItems.set(false);
    this.isOpen.set(true);
    this.opened.emit();

    const items = this.visibleItems();
    if (initialQuery) {
      this.activeIndex.set(items.findIndex(item => !item.disabled));
    } else {
      const current = this.currentValue();
      const selectedIdx = items.findIndex(item => item.value === current && !item.disabled);
      this.activeIndex.set(selectedIdx >= 0 ? selectedIdx : items.findIndex(item => !item.disabled));
    }

    setTimeout(() => {
      if (!this.isOpen()) return;
      if (this.showSearch()) {
        const inputEl = this.searchInput()?.nativeElement;
        if (inputEl) {
          inputEl.focus({ preventScroll: true });
          const len = inputEl.value.length;
          inputEl.setSelectionRange(len, len);
        }
      } else {
        this.listContainer()?.nativeElement.focus({ preventScroll: true });
      }
      this.scrollActiveIntoView();
    }, 0);
  }

  close(restoreFocus = false): void {
    if (!this.isOpen()) return;
    this.isOpen.set(false);
    this.query.set('');
    this.showAllItems.set(false);
    this.activeIndex.set(-1);
    this.onTouched();
    if (restoreFocus) {
      setTimeout(() => this.triggerButton()?.nativeElement.focus({ preventScroll: true }), 0);
    }
  }

  onSearchInput(value: string): void {
    this.query.set(value);
    this.showAllItems.set(false);
    const items = this.visibleItems();
    this.activeIndex.set(items.findIndex(item => !item.disabled));
  }

  clearSearch(): void {
    this.onSearchInput('');
    this.searchInput()?.nativeElement.focus({ preventScroll: true });
  }

  revealAll(): void {
    this.showAllItems.set(true);
    this.searchInput()?.nativeElement.focus({ preventScroll: true });
  }

  selectItem(item: RenderItem): void {
    if (item.disabled) return;
    this.currentValue.set(item.value);
    this.onChange(item.value);
    this.onTouched();
    this.valueChange.emit(item.value);
    this.close(true);
  }

  isSelected(item: RenderItem): boolean {
    const val = this.currentValue();
    if (item.isEmptyOption) {
      return val === item.value || (item.value === '' && val === null);
    }
    return val === item.value;
  }

  shouldShowGroupHeader(index: number): boolean {
    const items = this.visibleItems();
    const currentGroup = items[index]?.group;
    if (!currentGroup) return false;
    if (index === 0) return true;
    return items[index - 1]?.group !== currentGroup;
  }

  onTriggerKeydown(event: KeyboardEvent): void {
    if (this.isDisabled()) return;

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.open();
      return;
    }

    if (
      this.showSearch() &&
      event.key.length === 1 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      event.key !== ' '
    ) {
      event.preventDefault();
      this.open(event.key);
    }
  }

  onPanelKeydown(event: KeyboardEvent): void {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.moveActive(1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.moveActive(-1);
        break;
      case 'Enter': {
        event.preventDefault();
        const idx = this.activeIndex();
        const items = this.visibleItems();
        if (idx >= 0 && idx < items.length) {
          this.selectItem(items[idx]);
        }
        break;
      }
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        this.close(true);
        break;
      case 'Tab':
        this.close(false);
        break;
    }
  }

  onOverlayKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close(true);
    }
  }

  private moveActive(delta: number): void {
    const items = this.visibleItems();
    if (!items.length) {
      this.activeIndex.set(-1);
      return;
    }

    let next = this.activeIndex();
    for (let step = 0; step < items.length; step++) {
      next = (next + delta + items.length) % items.length;
      if (!items[next].disabled) {
        this.activeIndex.set(next);
        this.scrollActiveIntoView();
        return;
      }
    }
  }

  private scrollActiveIntoView(): void {
    const id = this.activeOptionId();
    if (!id) return;
    const container = this.listContainer()?.nativeElement;
    const el = container?.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
    el?.scrollIntoView({ block: 'nearest' });
  }
}
