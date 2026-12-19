import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatIconTestingModule } from '@angular/material/icon/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { formControl } from '@al00x/forms';

import { ItemRecord } from '../../../../core';
import { CacSelectOptionsComponent } from './select-options.component';

describe('CacSelectOptionsComponent', () => {
  let component: CacSelectOptionsComponent<any>;
  let fixture: ComponentFixture<CacSelectOptionsComponent<any>>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CacSelectOptionsComponent, NoopAnimationsModule, MatIconTestingModule],
    }).compileComponents();

    fixture = TestBed.createComponent(CacSelectOptionsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    document.querySelectorAll('.cdk-overlay-container').forEach((el) => el.remove());
  });

  async function openOptions(items: ItemRecord<number>[]) {
    fixture.componentRef.setInput('control', formControl<number | null>(null));
    fixture.componentRef.setInput('items', items);
    fixture.componentRef.setInput('tree', true);
    fixture.detectChanges();

    component.open();
    await new Promise((resolve) => setTimeout(resolve, 50));
    fixture.detectChanges();

    return Array.from(document.querySelectorAll<HTMLButtonElement>('button.option-item'));
  }

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('sets each option title to its display label, falling back to the label', async () => {
    const rows = await openOptions([
      { label: 'Downtown', value: 1, displayLabel: 'Tehran  ⟵  Downtown' },
      { label: 'Uptown', value: 2 },
    ]);

    expect(rows).toHaveLength(2);
    expect(rows[0].getAttribute('title')).toBe('Tehran  ⟵  Downtown');
    expect(rows[1].getAttribute('title')).toBe('Uptown');
  });
});
