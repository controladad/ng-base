import { Component } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatIconTestingModule } from '@angular/material/icon/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { CacTableComponent, TableClass, table } from './table.component';

interface TestItem {
  id: number;
  name: string;
  status: string;
  tag: string;
}

interface TableOverrides {
  selectable?: boolean;
  bulkActions?: boolean;
}

@Component({
  standalone: true,
  imports: [CacTableComponent],
  template: `
    <button id="before">before</button>
    <cac-table [options]="tableOptions"></cac-table>
    <button id="after">after</button>
  `,
})
class TableHostComponent {
  tableOptions!: TableClass<TestItem>;
}

const ITEMS: TestItem[] = [
  { id: 1, name: 'One', status: 'Active', tag: 'Tag 1' },
  { id: 2, name: 'Two', status: 'Inactive', tag: 'Tag 2' },
  { id: 3, name: 'Three', status: 'Active', tag: 'Tag 3' },
];

describe('CacTableComponent', () => {
  let fixture: ComponentFixture<TableHostComponent>;
  let host: TableHostComponent;

  function createOptions(overrides: TableOverrides = {}) {
    return table<TestItem>({
      itemsFn: () => of(ITEMS),
      columns: {
        name: { label: 'Name' },
        status: { label: 'Status', type: 'status' },
        tag: { label: 'Tag', type: 'tag' },
        action: { label: 'Action', type: 'button' },
      },
      actions: [{ type: 'button', content: 'View', action: () => undefined }],
      bulkActions:
        (overrides.bulkActions ?? true) ? [{ content: 'Delete', action: () => undefined }] : undefined,
      selectable: overrides.selectable,
    });
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TableHostComponent, MatIconTestingModule],
      providers: [provideNativeDateAdapter(), provideNoopAnimations(), provideRouter([])],
    }).compileComponents();
  });

  function setup(overrides: TableOverrides = {}): void {
    fixture = TestBed.createComponent(TableHostComponent);
    host = fixture.componentInstance;
    host.tableOptions = createOptions(overrides);
    fixture.detectChanges();
    tick(120);
    fixture.detectChanges();
  }

  function tableComponent(): CacTableComponent<TestItem> {
    return fixture.debugElement.query(By.directive(CacTableComponent))
      .componentInstance as CacTableComponent<TestItem>;
  }

  function root(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function rows(): HTMLTableRowElement[] {
    return Array.from(root().querySelectorAll<HTMLTableRowElement>('tbody tr.feature-table-row'));
  }

  function checkboxOf(row: HTMLElement): HTMLInputElement | null {
    return row.querySelector<HTMLInputElement>('input[type="checkbox"]');
  }

  function tabbableRowElements(): HTMLElement[] {
    return Array.from(
      root().querySelectorAll<HTMLElement>('tbody button, tbody input, tbody a[href], tbody [tabindex]'),
    ).filter((el) => !(el as HTMLButtonElement).disabled && el.tabIndex >= 0);
  }

  function pressSpace(target: HTMLElement): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
  }

  it('renders the rows', fakeAsync(() => {
    setup();

    expect(rows()).toHaveLength(ITEMS.length);
  }));

  describe('keyboard row navigation in selectable tables', () => {
    it('makes every row a Tab stop and keeps the row checkbox out of the Tab order', fakeAsync(() => {
      setup();

      const renderedRows = rows();
      expect(renderedRows).toHaveLength(ITEMS.length);

      renderedRows.forEach((row) => {
        expect(row.tabIndex).toBe(0);
        expect(checkboxOf(row)?.tabIndex).toBe(-1);
      });

      const headerCheckbox = root().querySelector<HTMLInputElement>('thead input[type="checkbox"]');
      expect(headerCheckbox?.tabIndex).toBe(0);
    }));

    it('takes controls inside rows out of the Tab order so Tab moves between rows', fakeAsync(() => {
      setup();

      const renderedRows = rows();
      renderedRows.forEach((row) => {
        const buttons = Array.from(row.querySelectorAll<HTMLElement>('button'));
        expect(buttons.length).toBeGreaterThanOrEqual(4);
        buttons.forEach((button) => expect(button.tabIndex).toBe(-1));
      });

      expect(tabbableRowElements()).toEqual(renderedRows);
    }));

    it('checks and unchecks the focused row with Space', fakeAsync(() => {
      setup();

      const firstRow = rows()[0];
      firstRow.focus();
      expect(document.activeElement).toBe(firstRow);

      const selectEvent = pressSpace(firstRow);
      fixture.detectChanges();

      expect(selectEvent.defaultPrevented).toBe(true);
      expect(tableComponent().options().selectionModel?.selected()).toEqual([ITEMS[0]]);
      expect(checkboxOf(firstRow)?.checked).toBe(true);
      expect(checkboxOf(rows()[1])?.checked).toBe(false);

      pressSpace(firstRow);
      fixture.detectChanges();

      expect(tableComponent().options().selectionModel?.selected()).toEqual([]);
      expect(checkboxOf(firstRow)?.checked).toBe(false);
    }));

    it('leaves Space to controls inside the row instead of toggling the row', fakeAsync(() => {
      setup();

      const firstRow = rows()[0];
      const button = firstRow.querySelector<HTMLElement>('button');
      if (!button) throw new Error('Expected an action button to render');

      pressSpace(button);
      fixture.detectChanges();

      expect(tableComponent().options().selectionModel?.selected()).toEqual([]);
    }));

    it('updates row and cell Tab stops when a table becomes selectable', fakeAsync(() => {
      setup({ bulkActions: false, selectable: false });

      expect(rows()[0].hasAttribute('tabindex')).toBe(false);
      expect(rows()[0].querySelectorAll<HTMLElement>('button')[0]?.tabIndex).toBe(0);

      host.tableOptions = createOptions();
      fixture.detectChanges();
      tick(120);
      fixture.detectChanges();

      const renderedRows = rows();
      expect(renderedRows[0].tabIndex).toBe(0);
      expect(checkboxOf(renderedRows[0])?.tabIndex).toBe(-1);
      renderedRows[0].querySelectorAll<HTMLElement>('button').forEach((button) => expect(button.tabIndex).toBe(-1));
      expect(tabbableRowElements()).toEqual(renderedRows);
    }));
  });

  describe('non-selectable tables', () => {
    it('leaves rows out of the Tab order and Space untouched', fakeAsync(() => {
      setup({ bulkActions: false, selectable: false });

      const renderedRows = rows();
      renderedRows.forEach((row) => {
        expect(row.hasAttribute('tabindex')).toBe(false);
      });

      const firstRow = renderedRows[0];
      const event = pressSpace(firstRow);
      fixture.detectChanges();

      expect(event.defaultPrevented).toBe(false);
      expect(tableComponent().options().selectionModel?.selected()).toEqual([]);
    }));
  });

  it('creates the component', fakeAsync(() => {
    setup({ bulkActions: false, selectable: false });

    expect(tableComponent()).toBeTruthy();
  }));
});
