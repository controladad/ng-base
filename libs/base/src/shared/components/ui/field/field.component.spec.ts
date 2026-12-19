import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Directionality } from '@angular/cdk/bidi';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatIconTestingModule } from '@angular/material/icon/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { By } from '@angular/platform-browser';
import { formControl, FormControlExtended } from '@al00x/forms';

import { ItemRecord } from '../../../../core';
import { CacSelectOptionsComponent } from '../select-options/select-options.component';
import { CacFieldComponent } from './field.component';

const LOCATION_SEPARATOR = '  ⟵  ';

const NESTED_ITEMS: ItemRecord<number>[] = [
  {
    label: 'Tehran',
    value: 1,
    children: [
      {
        label: 'Downtown',
        value: 2,
        displayLabel: `Tehran${LOCATION_SEPARATOR}Downtown`,
        children: [
          {
            label: 'Valiasr',
            value: 3,
            displayLabel: `Tehran${LOCATION_SEPARATOR}Downtown${LOCATION_SEPARATOR}Valiasr`,
          },
          { label: 'Enghelab', value: 4 },
        ],
      },
      { label: 'Uptown', value: 5 },
    ],
  },
  { label: 'Isfahan', value: 10 },
];

describe('CacFieldComponent tree-select', () => {
  let fixture: ComponentFixture<CacFieldComponent<any>>;
  let control: FormControlExtended;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CacFieldComponent, NoopAnimationsModule, MatIconTestingModule],
      providers: [provideNativeDateAdapter()],
    }).compileComponents();

    fixture = TestBed.createComponent(CacFieldComponent);
    control = formControl<any>(null);
  });

  afterEach(() => {
    (TestBed.inject(Directionality) as { value: 'ltr' | 'rtl' }).value = 'ltr';
    fixture.destroy();
    document.querySelectorAll('.cdk-overlay-container').forEach((el) => el.remove());
  });

  function setDirection(direction: 'ltr' | 'rtl') {
    (TestBed.inject(Directionality) as { value: 'ltr' | 'rtl' }).value = direction;
  }

  function createField(options: {
    items: ItemRecord<any>[];
    multiple?: boolean;
    clearable?: boolean;
    searchable?: boolean;
    controlType?: 'select' | 'tree-select';
  }) {
    fixture.componentRef.setInput('control', control);
    fixture.componentRef.setInput('controlType', options.controlType ?? 'tree-select');
    fixture.componentRef.setInput('items', options.items);
    fixture.componentRef.setInput('multiple', options.multiple ?? false);
    fixture.componentRef.setInput('clearable', options.clearable ?? false);
    if (options.searchable !== undefined) {
      fixture.componentRef.setInput('searchable', options.searchable);
    }
    fixture.componentRef.setInput('label', 'Location');
    fixture.detectChanges();
  }

  async function settle() {
    await new Promise((resolve) => setTimeout(resolve, 50));
    fixture.detectChanges();
  }

  // Waits long enough for the popover's deferred re-computation to run, so a
  // focused row set by the arrow keys is not overwritten by a late emission.
  async function settleDeferredFocus() {
    await new Promise((resolve) => setTimeout(resolve, 200));
    fixture.detectChanges();
  }

  async function openPanel() {
    await settle();
    const trigger = fixture.debugElement
      .queryAll(By.css('input'))
      .find((input) => (input.nativeElement as HTMLInputElement).tabIndex === 0);
    expect(trigger).toBeTruthy();
    (trigger!.nativeElement as HTMLInputElement).click();
    await settle();
    return fixture.debugElement.query(By.css('cac-select-options')).componentInstance as CacSelectOptionsComponent<any>;
  }

  function optionButtons(): HTMLButtonElement[] {
    return Array.from(document.querySelectorAll<HTMLButtonElement>('button'));
  }

  function itemRows(): HTMLButtonElement[] {
    return optionButtons().filter((row) => row.textContent?.trim() !== 'Select All');
  }

  function treeRows(): HTMLButtonElement[] {
    return Array.from(document.querySelectorAll<HTMLButtonElement>('button.option-item'));
  }

  function rowLabels(): string[] {
    return treeRows().map((row) => (row.textContent ?? '').replace(/[+−]/g, '').trim());
  }

  function rowByLabel(label: string): HTMLButtonElement | undefined {
    return treeRows().find((row) => (row.textContent ?? '').includes(label));
  }

  function toggleOf(label: string): HTMLElement | null {
    return rowByLabel(label)?.querySelector<HTMLElement>('.tree-toggle') ?? null;
  }

  function checkboxOf(label: string): HTMLInputElement {
    const checkbox = rowByLabel(label)?.querySelector<HTMLInputElement>('input[type="checkbox"]');
    expect(checkbox).toBeTruthy();
    return checkbox!;
  }

  function headerText(): string {
    return Array.from(document.querySelectorAll('.options-menu-panel p'))
      .map((p) => p.textContent?.trim() ?? '')
      .join(' ');
  }

  function panelText(): string {
    return document.querySelector('.options-menu-panel')?.textContent ?? '';
  }

  function searchInput(): HTMLInputElement | null {
    return document.querySelector<HTMLInputElement>('.filter-input input');
  }

  async function search(term: string) {
    const input = searchInput();
    expect(input).toBeTruthy();
    input!.value = term;
    input!.dispatchEvent(new Event('input'));
    await new Promise((resolve) => setTimeout(resolve, 150));
    fixture.detectChanges();
  }

  function pressKey(key: string, target: EventTarget | null = searchInput()) {
    expect(target).toBeTruthy();
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    target!.dispatchEvent(event);
    fixture.detectChanges();
    return event;
  }

  // Presses Space in the open popover and, exactly like a browser, types the
  // character when the keydown was left to the page default.
  async function pressSpace(): Promise<KeyboardEvent> {
    const input = searchInput();
    expect(input).toBeTruthy();
    const event = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
    input!.dispatchEvent(event);
    fixture.detectChanges();

    if (!event.defaultPrevented) {
      input!.value += ' ';
      input!.dispatchEvent(new Event('input'));
      await new Promise((resolve) => setTimeout(resolve, 150));
      fixture.detectChanges();
    } else {
      await settle();
    }

    return event;
  }

  function panelElement(): HTMLElement {
    const panel = document.querySelector<HTMLElement>('.options-menu-panel');
    expect(panel).toBeTruthy();
    return panel!;
  }

  // Mimics a browser click: mousedown focuses the closest focusable element before click fires.
  function clickLikeBrowser(target: HTMLElement) {
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    target.dispatchEvent(down);
    if (!down.defaultPrevented) {
      target.closest<HTMLElement>('button, input, [tabindex]')?.focus();
    }
    target.click();
    fixture.detectChanges();
  }

  function pressKeyOnFocusedElement(key: string) {
    const target = document.activeElement;
    expect(target).toBeTruthy();
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    target!.dispatchEvent(event);
    fixture.detectChanges();
    return event;
  }

  // Dispatches Space to whatever currently has focus and applies the browser's
  // default activation for a focused button when the keydown was not prevented.
  async function pressSpaceOnFocusedElement() {
    const target = document.activeElement as HTMLElement | null;
    expect(target).toBeTruthy();
    const event = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
    target!.dispatchEvent(event);
    fixture.detectChanges();
    if (!event.defaultPrevented && target instanceof HTMLButtonElement) {
      target.click();
    }
    await settle();
    return event;
  }

  it('lists every flat item and selects a single value with its display label', async () => {
    createField({
      items: [
        { label: 'Downtown', value: 1, displayLabel: `Tehran${LOCATION_SEPARATOR}Downtown` },
        { label: 'Uptown', value: 2 },
      ],
    });

    await openPanel();
    const rows = itemRows();
    expect(rows).toHaveLength(2);

    rows[0].click();
    fixture.detectChanges();

    expect(control.value).toBe(1);
    expect(control.displayText).toBe(`Tehran${LOCATION_SEPARATOR}Downtown`);
  });

  it('falls back to the label for the closed field when no display label exists', async () => {
    createField({ items: [{ label: 'Uptown', value: 2 }] });

    await openPanel();
    itemRows()[0].click();
    fixture.detectChanges();

    expect(control.value).toBe(2);
    expect(control.displayText).toBe('Uptown');
  });

  it('selects multiple values, ticks their checkboxes and shows the localized count', async () => {
    createField({
      multiple: true,
      items: [
        { label: 'Downtown', value: 1 },
        { label: 'Uptown', value: 2 },
        { label: 'Suburb', value: 3 },
      ],
    });

    const options = await openPanel();
    const rows = itemRows();
    expect(optionButtons().map((row) => row.textContent?.trim())).toContain('Select All');

    rows[0].click();
    fixture.detectChanges();
    rows[1].click();
    fixture.detectChanges();

    expect(rows[0].querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked).toBe(true);
    expect(rows[1].querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked).toBe(true);
    expect(control.displayText).toBe('2 selected');
    expect(itemRows()).toHaveLength(3);

    options.close();
    fixture.detectChanges();

    expect(control.value).toEqual([1, 2]);
  });

  it('does not select disabled items', async () => {
    createField({
      items: [
        { label: 'Downtown', value: 1, disabled: true },
        { label: 'Uptown', value: 2 },
      ],
    });

    await openPanel();
    const rows = itemRows();
    expect(rows[0].disabled).toBe(true);

    rows[0].click();
    fixture.detectChanges();

    expect(control.value).toBeNull();
    expect(control.displayText ?? '').toBe('');
  });

  it('resets value and display text when cleared', async () => {
    createField({
      clearable: true,
      items: [{ label: 'Downtown', value: 1, displayLabel: `Tehran${LOCATION_SEPARATOR}Downtown` }],
    });

    control.setValue(1);
    fixture.detectChanges();
    expect(control.displayText).toBe(`Tehran${LOCATION_SEPARATOR}Downtown`);

    const clearIcon = fixture.debugElement
      .queryAll(By.css('cac-icon'))
      .find((icon) => (icon.componentInstance as { icon?: string }).icon === 'close');
    expect(clearIcon).toBeTruthy();
    (clearIcon!.nativeElement as HTMLElement).firstElementChild!.dispatchEvent(
      new MouseEvent('click', { bubbles: true }),
    );
    fixture.detectChanges();

    expect(control.value).toBeNull();
    expect(control.displayText ?? '').toBe('');
  });

  it('renders no expand/collapse toggles for a flat item list and selects like a select', async () => {
    createField({
      items: [
        { label: 'Downtown', value: 1 },
        { label: 'Uptown', value: 2 },
      ],
    });

    await openPanel();
    const rows = itemRows();
    expect(rows.map((row) => row.textContent?.trim())).toEqual(['Downtown', 'Uptown']);
    expect(
      rows.flatMap((row) => Array.from(row.querySelectorAll('button, [role="button"], mat-icon, cac-icon'))),
    ).toHaveLength(0);

    rows[1].click();
    fixture.detectChanges();

    expect(control.value).toBe(2);
    expect(control.displayText).toBe('Uptown');
  });

  it('opens a nested item list showing only top-level items', async () => {
    createField({ items: NESTED_ITEMS });

    await openPanel();

    expect(rowLabels()).toEqual(['Tehran', 'Isfahan']);
    expect(toggleOf('Tehran')?.textContent).toBe('+');
    expect(toggleOf('Isfahan')).toBeNull();
  });

  it('expands exactly one level and collapses that subtree back', async () => {
    createField({ items: NESTED_ITEMS });
    await openPanel();

    toggleOf('Tehran')!.click();
    await settle();

    expect(rowLabels()).toEqual(['Tehran', 'Downtown', 'Uptown', 'Isfahan']);
    expect(toggleOf('Tehran')?.textContent).toBe('−');
    expect(toggleOf('Downtown')?.textContent).toBe('+');
    expect(rowLabels()).not.toContain('Valiasr');

    toggleOf('Tehran')!.click();
    await settle();

    expect(rowLabels()).toEqual(['Tehran', 'Isfahan']);
    expect(toggleOf('Tehran')?.textContent).toBe('+');
  });

  it('resets descendant expansion when a branch is collapsed', async () => {
    createField({ items: NESTED_ITEMS });
    await openPanel();

    toggleOf('Tehran')!.click();
    await settle();
    toggleOf('Downtown')!.click();
    await settle();
    expect(rowLabels()).toContain('Valiasr');

    toggleOf('Tehran')!.click();
    await settle();
    toggleOf('Tehran')!.click();
    await settle();

    expect(rowLabels()).toEqual(['Tehran', 'Downtown', 'Uptown', 'Isfahan']);
    expect(toggleOf('Downtown')?.textContent).toBe('+');
  });

  it('expands recursively to the deepest level with growing indentation', async () => {
    createField({ items: NESTED_ITEMS });
    await openPanel();

    toggleOf('Tehran')!.click();
    await settle();
    toggleOf('Downtown')!.click();
    await settle();

    expect(rowLabels()).toEqual(['Tehran', 'Downtown', 'Valiasr', 'Enghelab', 'Uptown', 'Isfahan']);
    expect(rowByLabel('Tehran')!.dataset['depth']).toBe('0');
    expect(rowByLabel('Downtown')!.dataset['depth']).toBe('1');
    expect(rowByLabel('Valiasr')!.dataset['depth']).toBe('2');
    // Logical padding mirrors correctly in RTL interfaces.
    expect(rowByLabel('Downtown')!.style.paddingInlineStart).toBe('2rem');
    expect(rowByLabel('Valiasr')!.style.paddingInlineStart).toBe('3.25rem');
    expect(toggleOf('Downtown')?.textContent).toBe('−');
    expect(toggleOf('Uptown')).toBeNull();
    expect(toggleOf('Valiasr')).toBeNull();
  });

  it('reveals and highlights the selected node when reopened', async () => {
    createField({ items: NESTED_ITEMS });
    await openPanel();

    toggleOf('Tehran')!.click();
    await settle();
    toggleOf('Downtown')!.click();
    await settle();
    rowByLabel('Valiasr')!.click();
    await settle();
    expect(control.value).toBe(3);

    await openPanel();

    expect(rowLabels()).toEqual(['Tehran', 'Downtown', 'Valiasr', 'Enghelab', 'Uptown', 'Isfahan']);
    expect(toggleOf('Tehran')?.textContent).toBe('−');
    expect(toggleOf('Downtown')?.textContent).toBe('−');
    expect(rowByLabel('Valiasr')!.classList.contains('option-selected')).toBe(true);
    expect(control.displayText).toBe(`Tehran${LOCATION_SEPARATOR}Downtown${LOCATION_SEPARATOR}Valiasr`);
  });

  it('selects a nested leaf, updates the field and closes the popover in single mode', async () => {
    createField({ items: NESTED_ITEMS });
    const options = await openPanel();

    toggleOf('Tehran')!.click();
    await settle();
    rowByLabel('Uptown')!.click();
    await settle();

    expect(control.value).toBe(5);
    expect(control.displayText).toBe('Uptown');
    expect(options.trigger.menuOpen).toBe(false);
  });

  it('expands on the toggle without changing the selection in multi mode', async () => {
    createField({ multiple: true, items: NESTED_ITEMS });
    await openPanel();

    toggleOf('Tehran')!.click();
    await settle();

    expect(rowLabels()).toEqual(['Select All', 'Tehran', 'Downtown', 'Uptown', 'Isfahan']);
    expect(checkboxOf('Tehran').checked).toBe(false);
    expect(headerText()).toContain('0 Item(s) Selected');
  });

  it('ticks a parent and every enabled descendant, keeps the popover open and sends all ids', async () => {
    createField({ multiple: true, items: NESTED_ITEMS });
    const options = await openPanel();

    toggleOf('Tehran')!.click();
    await settle();
    toggleOf('Downtown')!.click();
    await settle();

    rowByLabel('Tehran')!.click();
    await settle();

    expect(checkboxOf('Tehran').checked).toBe(true);
    expect(checkboxOf('Downtown').checked).toBe(true);
    expect(checkboxOf('Valiasr').checked).toBe(true);
    expect(checkboxOf('Enghelab').checked).toBe(true);
    expect(checkboxOf('Uptown').checked).toBe(true);
    expect(checkboxOf('Isfahan').checked).toBe(false);
    expect(checkboxOf('Tehran').indeterminate).toBe(false);
    expect(headerText()).toContain('5 Item(s) Selected');
    expect(options.trigger.menuOpen).toBe(true);

    options.close();
    fixture.detectChanges();

    expect(new Set(control.value)).toEqual(new Set([1, 2, 3, 4, 5]));
    expect(control.displayText).toBe('5 selected');
  });

  it('leaves a parent indeterminate when a descendant is unticked and clears it when re-ticked', async () => {
    createField({ multiple: true, items: NESTED_ITEMS });
    await openPanel();

    toggleOf('Tehran')!.click();
    await settle();
    toggleOf('Downtown')!.click();
    await settle();
    rowByLabel('Tehran')!.click();
    await settle();

    rowByLabel('Enghelab')!.click();
    await settle();

    expect(checkboxOf('Enghelab').checked).toBe(false);
    expect(checkboxOf('Tehran').checked).toBe(true);
    expect(checkboxOf('Tehran').indeterminate).toBe(true);
    expect(checkboxOf('Downtown').indeterminate).toBe(true);
    expect(headerText()).toContain('4 Item(s) Selected');

    rowByLabel('Enghelab')!.click();
    await settle();

    expect(checkboxOf('Tehran').indeterminate).toBe(false);
    expect(checkboxOf('Tehran').checked).toBe(true);
    expect(headerText()).toContain('5 Item(s) Selected');
  });

  it('clears the whole branch when an indeterminate parent is unticked', async () => {
    createField({ multiple: true, items: NESTED_ITEMS });
    const options = await openPanel();

    toggleOf('Tehran')!.click();
    await settle();
    toggleOf('Downtown')!.click();
    await settle();
    rowByLabel('Tehran')!.click();
    await settle();
    rowByLabel('Enghelab')!.click();
    await settle();
    expect(checkboxOf('Tehran').indeterminate).toBe(true);

    rowByLabel('Tehran')!.click();
    await settle();

    expect(checkboxOf('Tehran').checked).toBe(false);
    expect(checkboxOf('Tehran').indeterminate).toBe(false);
    expect(checkboxOf('Downtown').checked).toBe(false);
    expect(checkboxOf('Valiasr').checked).toBe(false);
    expect(checkboxOf('Uptown').checked).toBe(false);
    expect(headerText()).toContain('0 Item(s) Selected');

    options.close();
    fixture.detectChanges();

    expect(control.value ?? []).toEqual([]);
  });

  it('renders a checkbox on disabled rows and does not tick them with their parent', async () => {
    createField({
      multiple: true,
      items: [
        {
          label: 'Tehran',
          value: 1,
          children: [
            { label: 'Downtown', value: 2 },
            { label: 'Restricted', value: 3, disabled: true },
            {
              label: 'Uptown',
              value: 5,
              children: [{ label: 'Hidden', value: 6, disabled: true }],
            },
          ],
        },
      ],
    });
    const options = await openPanel();

    toggleOf('Tehran')!.click();
    await settle();

    rowByLabel('Tehran')!.click();
    await settle();

    expect(checkboxOf('Tehran').checked).toBe(true);
    expect(checkboxOf('Tehran').indeterminate).toBe(false);
    expect(checkboxOf('Downtown').checked).toBe(true);
    expect(checkboxOf('Uptown').checked).toBe(true);
    expect(checkboxOf('Restricted').checked).toBe(false);
    expect(headerText()).toContain('3 Item(s) Selected');

    options.close();
    fixture.detectChanges();

    expect(new Set(control.value)).toEqual(new Set([1, 2, 5]));
  });

  it('shows the select search field at the top of the tree popover', async () => {
    createField({ items: NESTED_ITEMS });
    await openPanel();

    const input = searchInput();
    expect(input).toBeTruthy();
    expect(input!.placeholder).toContain('Search In Items');
    expect(document.querySelector('.filter-input mat-icon svg')).toBeTruthy();
  });

  it('keeps the search field in tree mode even when the field is not searchable', async () => {
    createField({ items: NESTED_ITEMS, searchable: false });
    await openPanel();

    expect(searchInput()).toBeTruthy();
  });

  it('matches on the item label only, ignoring additional search data', async () => {
    createField({
      items: [
        { label: 'Tehran', value: 1, additionalData: 'capital' },
        { label: 'Isfahan', value: 2 },
      ],
    });
    await openPanel();

    await search('capital');

    expect(treeRows()).toHaveLength(0);
    expect(panelText()).toContain('No Matching Items Found.');
  });

  it('filters the tree to matches plus their auto-expanded ancestors', async () => {
    createField({ items: NESTED_ITEMS });
    await openPanel();

    await search('valiasr');

    expect(rowLabels()).toEqual(['Tehran', 'Downtown', 'Valiasr']);
  });

  it('matches labels case-insensitively', async () => {
    createField({ items: NESTED_ITEMS });
    await openPanel();

    await search('VALIASR');

    expect(rowLabels()).toEqual(['Tehran', 'Downtown', 'Valiasr']);
  });

  it('hides non-matching branches and non-matching children of a matched node', async () => {
    createField({ items: NESTED_ITEMS });
    await openPanel();

    await search('downtown');

    expect(rowLabels()).toEqual(['Tehran', 'Downtown']);
    expect(rowLabels()).not.toContain('Valiasr');
    expect(rowLabels()).not.toContain('Enghelab');
    expect(rowLabels()).not.toContain('Uptown');
    expect(rowLabels()).not.toContain('Isfahan');
  });

  it('shows the no-items state when the search matches nothing', async () => {
    createField({ items: NESTED_ITEMS });
    await openPanel();

    await search('nowhere');

    expect(treeRows()).toHaveLength(0);
    expect(panelText()).toContain('No Matching Items Found.');
  });

  it('restores the collapsed top-level view when the search is cleared', async () => {
    createField({ items: NESTED_ITEMS });
    await openPanel();

    toggleOf('Tehran')!.click();
    await settle();
    expect(rowLabels()).toEqual(['Tehran', 'Downtown', 'Uptown', 'Isfahan']);

    await search('isfahan');
    expect(rowLabels()).toEqual(['Isfahan']);

    await search('');
    expect(rowLabels()).toEqual(['Tehran', 'Isfahan']);
    expect(toggleOf('Tehran')?.textContent).toBe('+');
  });

  it('keeps the control value and selection across search and clearing', async () => {
    createField({ items: NESTED_ITEMS });
    const options = await openPanel();

    toggleOf('Tehran')!.click();
    await settle();
    toggleOf('Downtown')!.click();
    await settle();
    rowByLabel('Valiasr')!.click();
    await settle();
    expect(control.value).toBe(3);

    await openPanel();
    await search('vali');
    expect(rowLabels()).toEqual(['Tehran', 'Downtown', 'Valiasr']);
    expect(control.value).toBe(3);

    await search('');
    expect(control.value).toBe(3);
    expect(rowLabels()).toEqual(['Tehran', 'Isfahan']);

    options.close();
    fixture.detectChanges();
    await openPanel();
    expect(rowByLabel('Valiasr')!.classList.contains('option-selected')).toBe(true);
  });

  it('preserves a selection made during a search after clearing it', async () => {
    createField({ multiple: true, items: NESTED_ITEMS });
    const options = await openPanel();

    await search('uptown');
    expect(rowLabels()).toEqual(['Tehran', 'Uptown']);
    rowByLabel('Uptown')!.click();
    await settle();
    expect(checkboxOf('Uptown').checked).toBe(true);

    await search('');
    expect(rowLabels()).toEqual(['Select All', 'Tehran', 'Isfahan']);
    expect(headerText()).toContain('1 Item(s) Selected');

    options.close();
    fixture.detectChanges();
    expect(control.value).toEqual([5]);

    await openPanel();
    expect(checkboxOf('Uptown').checked).toBe(true);
  });

  it('selects the highlighted option with Space while the search box is empty', async () => {
    createField({
      multiple: true,
      items: [
        { label: 'Downtown', value: 1 },
        { label: 'Uptown', value: 2 },
        { label: 'Suburb', value: 3 },
      ],
    });
    await openPanel();
    await settleDeferredFocus();

    // The "all" row is highlighted on open; an arrow key moves to the first option.
    pressKey('ArrowDown');

    const event = await pressSpace();

    expect(event.defaultPrevented).toBe(true);
    expect(checkboxOf('Downtown').checked).toBe(true);
    expect(checkboxOf('Uptown').checked).toBe(false);
    expect(headerText()).toContain('1 Item(s) Selected');
  });

  it('selects the highlighted option with Space in a popover without a search box', async () => {
    createField({
      multiple: true,
      controlType: 'select',
      searchable: false,
      items: [
        { label: 'Downtown', value: 1 },
        { label: 'Uptown', value: 2 },
      ],
    });
    await openPanel();
    expect(searchInput()).toBeNull();
    await settleDeferredFocus();

    pressKey('ArrowDown', panelElement());
    const event = pressKey(' ', panelElement());
    await settle();

    expect(event.defaultPrevented).toBe(true);
    expect(checkboxOf('Downtown').checked).toBe(true);
    expect(headerText()).toContain('1 Item(s) Selected');
  });

  it('selects and clears everything with Space on the all row', async () => {
    createField({
      multiple: true,
      items: [
        { label: 'Downtown', value: 1 },
        { label: 'Uptown', value: 2 },
        { label: 'Suburb', value: 3 },
      ],
    });
    await openPanel();
    expect(rowLabels()).toEqual(['Select All', 'Downtown', 'Uptown', 'Suburb']);
    await settleDeferredFocus();

    const selected = await pressSpace();
    expect(selected.defaultPrevented).toBe(true);
    expect(itemRows().map((row) => row.querySelector<HTMLInputElement>('input[type="checkbox"]')!.checked)).toEqual([
      true,
      true,
      true,
    ]);
    expect(headerText()).toContain('3 Item(s) Selected');

    const cleared = await pressSpace();
    expect(cleared.defaultPrevented).toBe(true);
    expect(itemRows().map((row) => row.querySelector<HTMLInputElement>('input[type="checkbox"]')!.checked)).toEqual([
      false,
      false,
      false,
    ]);
    expect(headerText()).toContain('0 Item(s) Selected');
  });

  it('clears everything when Select All is clicked while indeterminate and clicked again', async () => {
    createField({
      multiple: true,
      items: [
        { label: 'Downtown', value: 1 },
        { label: 'Uptown', value: 2 },
        { label: 'Suburb', value: 3 },
      ],
    });
    await openPanel();
    expect(rowLabels()).toEqual(['Select All', 'Downtown', 'Uptown', 'Suburb']);
    await settleDeferredFocus();

    const allCheckbox = () => checkboxOf('Select All');

    // Ticking one item by hand leaves Select All indeterminate.
    rowByLabel('Uptown')!.click();
    await settle();
    expect(allCheckbox().indeterminate).toBe(true);
    expect(allCheckbox().checked).toBe(false);
    expect(headerText()).toContain('1 Item(s) Selected');

    // Clicking the indeterminate Select All selects every item.
    rowByLabel('Select All')!.click();
    await settle();
    expect(itemRows().map((row) => row.querySelector<HTMLInputElement>('input[type="checkbox"]')!.checked)).toEqual([
      true,
      true,
      true,
    ]);
    expect(allCheckbox().indeterminate).toBe(false);
    expect(allCheckbox().checked).toBe(true);
    expect(headerText()).toContain('3 Item(s) Selected');

    // Clicking it again clears every item.
    rowByLabel('Select All')!.click();
    await settle();
    expect(itemRows().map((row) => row.querySelector<HTMLInputElement>('input[type="checkbox"]')!.checked)).toEqual([
      false,
      false,
      false,
    ]);
    expect(allCheckbox().indeterminate).toBe(false);
    expect(allCheckbox().checked).toBe(false);
    expect(headerText()).toContain('0 Item(s) Selected');
  });

  it('clears every tree branch when Select All is clicked while indeterminate and clicked again', async () => {
    createField({ multiple: true, items: NESTED_ITEMS });
    await openPanel();
    await settleDeferredFocus();

    const allCheckbox = () => checkboxOf('Select All');

    rowByLabel('Tehran')!.click();
    await settle();
    expect(allCheckbox().indeterminate).toBe(true);
    expect(headerText()).toContain('5 Item(s) Selected');

    rowByLabel('Select All')!.click();
    await settle();
    expect(allCheckbox().indeterminate).toBe(false);
    expect(allCheckbox().checked).toBe(true);
    expect(headerText()).toContain('6 Item(s) Selected');

    rowByLabel('Select All')!.click();
    await settle();
    expect(allCheckbox().indeterminate).toBe(false);
    expect(allCheckbox().checked).toBe(false);
    expect(headerText()).toContain('0 Item(s) Selected');
  });

  it('selects a parent Location and its branch with Space', async () => {
    createField({ multiple: true, items: NESTED_ITEMS });
    await openPanel();
    await settleDeferredFocus();

    toggleOf('Tehran')!.click();
    await settleDeferredFocus();
    toggleOf('Downtown')!.click();
    await settleDeferredFocus();
    // Focus is on Downtown after expanding it; move back to its parent.
    pressKey('ArrowUp');
    expect(rowByLabel('Tehran')!.classList.contains('option-focused')).toBe(true);

    const event = await pressSpace();

    expect(event.defaultPrevented).toBe(true);
    expect(checkboxOf('Tehran').checked).toBe(true);
    expect(checkboxOf('Downtown').checked).toBe(true);
    expect(checkboxOf('Valiasr').checked).toBe(true);
    expect(checkboxOf('Enghelab').checked).toBe(true);
    expect(checkboxOf('Uptown').checked).toBe(true);
    expect(checkboxOf('Isfahan').checked).toBe(false);
    expect(headerText()).toContain('5 Item(s) Selected');
  });

  it('selects only the highlighted child with Space after expanding with the toggle button', async () => {
    createField({
      multiple: true,
      items: [
        {
          label: 'Tehran',
          value: 1,
          children: [
            { label: 'Downtown', value: 2 },
            { label: 'Uptown', value: 3 },
          ],
        },
        { label: 'Isfahan', value: 4 },
      ],
    });
    await openPanel();
    await settleDeferredFocus();

    clickLikeBrowser(toggleOf('Tehran')!);
    await settleDeferredFocus();
    expect(rowLabels()).toEqual(['Select All', 'Tehran', 'Downtown', 'Uptown', 'Isfahan']);
    expect(document.activeElement).toBe(rowByLabel('Tehran'));

    pressKeyOnFocusedElement('ArrowDown');
    expect(rowByLabel('Downtown')!.classList.contains('option-focused')).toBe(true);
    expect(document.activeElement).toBe(rowByLabel('Downtown'));

    await pressSpaceOnFocusedElement();

    expect(checkboxOf('Downtown').checked).toBe(true);
    expect(checkboxOf('Tehran').checked).toBe(false);
    expect(checkboxOf('Uptown').checked).toBe(false);
    expect(checkboxOf('Isfahan').checked).toBe(false);
    expect(headerText()).toContain('1 Item(s) Selected');
  });

  it('does nothing with Space on a disabled option', async () => {
    createField({
      multiple: true,
      items: [
        {
          label: 'Tehran',
          value: 1,
          children: [
            { label: 'Downtown', value: 2 },
            { label: 'Restricted', value: 3, disabled: true },
          ],
        },
      ],
    });
    await openPanel();
    await settleDeferredFocus();

    toggleOf('Tehran')!.click();
    await settleDeferredFocus();
    pressKey('ArrowDown');
    pressKey('ArrowDown');
    expect(rowByLabel('Restricted')!.classList.contains('option-focused')).toBe(true);

    await pressSpace();

    expect(checkboxOf('Tehran').checked).toBe(false);
    expect(checkboxOf('Restricted').checked).toBe(false);
    expect(headerText()).toContain('0 Item(s) Selected');
  });

  it('types a space into the search text instead of selecting once there is text', async () => {
    createField({
      multiple: true,
      items: [
        { label: 'Tehran Downtown', value: 1 },
        { label: 'Uptown', value: 2 },
      ],
    });
    await openPanel();

    await search('tehran');
    expect(rowLabels()).toEqual(['Tehran Downtown']);
    const countBefore = headerText();

    const event = await pressSpace();

    expect(event.defaultPrevented).toBe(false);
    expect(searchInput()!.value).toBe('tehran ');
    expect(rowLabels()).toEqual(['Tehran Downtown']);
    expect(checkboxOf('Tehran Downtown').checked).toBe(false);
    expect(headerText()).toBe(countBefore);
  });

  it('expands on ArrowLeft and collapses on ArrowRight in RTL tree popovers', async () => {
    setDirection('rtl');
    createField({ items: NESTED_ITEMS });
    await openPanel();
    await settleDeferredFocus();

    // Already collapsed: collapsing again is a no-op.
    const collapseCollapsed = pressKey('ArrowRight');
    expect(collapseCollapsed.defaultPrevented).toBe(false);
    expect(rowLabels()).toEqual(['Tehran', 'Isfahan']);
    expect(rowByLabel('Tehran')!.getAttribute('aria-expanded')).toBe('false');

    const left = pressKey('ArrowLeft');
    expect(left.defaultPrevented).toBe(true);
    expect(rowLabels()).toEqual(['Tehran', 'Downtown', 'Uptown', 'Isfahan']);
    expect(rowByLabel('Tehran')!.getAttribute('aria-expanded')).toBe('true');

    // Already expanded: expanding again is a no-op.
    const expandAgain = pressKey('ArrowLeft');
    expect(expandAgain.defaultPrevented).toBe(false);
    expect(rowLabels()).toEqual(['Tehran', 'Downtown', 'Uptown', 'Isfahan']);

    const right = pressKey('ArrowRight');
    expect(right.defaultPrevented).toBe(true);
    expect(rowLabels()).toEqual(['Tehran', 'Isfahan']);
    expect(rowByLabel('Tehran')!.getAttribute('aria-expanded')).toBe('false');

    const collapseAgain = pressKey('ArrowRight');
    expect(collapseAgain.defaultPrevented).toBe(false);
    expect(rowLabels()).toEqual(['Tehran', 'Isfahan']);
  });

  it('expands on ArrowRight and collapses on ArrowLeft in LTR tree popovers', async () => {
    setDirection('ltr');
    createField({ items: NESTED_ITEMS, multiple: true });
    await openPanel();
    await settleDeferredFocus();

    // The all row is highlighted on open; move to the first parent row.
    pressKey('ArrowDown');
    expect(rowByLabel('Tehran')!.classList.contains('option-focused')).toBe(true);
    pressKey('ArrowRight');
    expect(rowLabels()).toEqual(['Select All', 'Tehran', 'Downtown', 'Uptown', 'Isfahan']);
    expect(rowByLabel('Tehran')!.getAttribute('aria-expanded')).toBe('true');
    // Expanding does not tick the parent or its descendants.
    expect(checkboxOf('Tehran').checked).toBe(false);
    expect(checkboxOf('Downtown').checked).toBe(false);

    pressKey('ArrowLeft');
    expect(rowLabels()).toEqual(['Select All', 'Tehran', 'Isfahan']);
    expect(rowByLabel('Tehran')!.getAttribute('aria-expanded')).toBe('false');
    expect(headerText()).toContain('0 Item(s) Selected');
  });

  it('does nothing on Left/Right for leaves and disabled options', async () => {
    createField({
      items: [
        {
          label: 'Tehran',
          value: 1,
          disabled: true,
          children: [{ label: 'Downtown', value: 2 }],
        },
        { label: 'Isfahan', value: 3 },
      ],
    });
    await openPanel();
    await settleDeferredFocus();

    const disabledArrow = pressKey('ArrowRight');
    expect(disabledArrow.defaultPrevented).toBe(false);
    expect(rowLabels()).toEqual(['Tehran', 'Isfahan']);
    expect(rowByLabel('Isfahan')!.hasAttribute('aria-expanded')).toBe(false);

    pressKey('ArrowDown');
    expect(rowByLabel('Isfahan')!.classList.contains('option-focused')).toBe(true);
    const leafRight = pressKey('ArrowRight');
    const leafLeft = pressKey('ArrowLeft');
    expect(leafRight.defaultPrevented).toBe(false);
    expect(leafLeft.defaultPrevented).toBe(false);
    expect(rowLabels()).toEqual(['Tehran', 'Isfahan']);
    expect(control.value).toBeNull();
  });

  it('ignores Left/Right while search narrows the tree popover', async () => {
    setDirection('rtl');
    createField({ items: NESTED_ITEMS });
    await openPanel();
    await settleDeferredFocus();

    await search('down');
    expect(rowLabels()).toEqual(['Tehran', 'Downtown']);

    const expand = pressKey('ArrowLeft');
    const collapse = pressKey('ArrowRight');
    await settle();

    expect(expand.defaultPrevented).toBe(false);
    expect(collapse.defaultPrevented).toBe(false);
    expect(rowLabels()).toEqual(['Tehran', 'Downtown']);
  });

  it('leaves Enter, Escape, Tab and the arrow keys behaving as before', async () => {
    createField({
      items: [
        { label: 'Downtown', value: 1 },
        { label: 'Uptown', value: 2 },
      ],
    });

    let options = await openPanel();
    pressKey('ArrowDown');
    expect(rowByLabel('Uptown')!.classList.contains('option-focused')).toBe(true);

    pressKey('Enter');
    await settle();
    expect(control.value).toBe(2);
    expect(options.trigger.menuOpen).toBe(false);

    options = await openPanel();
    pressKey('Escape');
    await settle();
    expect(options.trigger.menuOpen).toBe(false);
    expect(control.value).toBe(2);

    options = await openPanel();
    pressKey('Tab');
    await settle();
    expect(options.trigger.menuOpen).toBe(false);
    expect(control.value).toBe(2);
  });
});
