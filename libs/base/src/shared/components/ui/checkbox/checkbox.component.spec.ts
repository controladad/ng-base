import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CacCheckboxComponent } from './checkbox.component';

describe('CacCheckboxComponent', () => {
  let component: CacCheckboxComponent;
  let fixture: ComponentFixture<CacCheckboxComponent>;

  const input = (): HTMLInputElement =>
    fixture.nativeElement.querySelector('input[type="checkbox"]') as HTMLInputElement;

  const setTabIndex = (value: number): void => {
    fixture.componentRef.setInput('tabIndex', value);
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CacCheckboxComponent],
    });
    fixture = TestBed.createComponent(CacCheckboxComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('tab order', () => {
    it('is tabbable when no tab index is given', () => {
      expect(input().tabIndex).toBe(0);
    });

    it('leaves the Tab order when the tab index is -1', () => {
      setTabIndex(-1);

      expect(input().tabIndex).toBe(-1);
    });
  });

  describe('while out of the Tab order', () => {
    beforeEach(() => setTabIndex(-1));

    it('still toggles by mouse', () => {
      const onChange = jest.fn();
      component.onChange.subscribe(onChange);

      input().click();
      fixture.detectChanges();

      expect(onChange).toHaveBeenCalledWith(true);
    });

    it('still shows the checked state', () => {
      fixture.componentRef.setInput('checked', true);
      fixture.detectChanges();

      expect(input().checked).toBe(true);
    });

    it('still shows the indeterminate state', () => {
      fixture.componentRef.setInput('indeterminate', true);
      fixture.detectChanges();

      expect(input().indeterminate).toBe(true);
      expect(input().getAttribute('aria-checked')).toBe('mixed');
    });

    it('still respects the disabled state', () => {
      const onChange = jest.fn();
      component.onChange.subscribe(onChange);

      component.control.disable();
      fixture.detectChanges();
      input().click();
      fixture.detectChanges();

      expect(input().disabled).toBe(true);
      expect(onChange).not.toHaveBeenCalled();
    });
  });
});
