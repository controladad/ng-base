import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SpaceToggleDirective } from './space-toggle.directive';

@Component({
  standalone: true,
  imports: [SpaceToggleDirective],
  template: `
    <div id="row" tabindex="0" cacSpaceToggle (cacSpaceToggle)="toggle()" [cacSpaceToggleSuppressed]="suppressed">
      <span id="label">Row label</span>
      <button id="button" type="button">Action</button>
      <a id="link" href="#target">Link</a>
      <input id="input" />
      <select id="select">
        <option>One</option>
      </select>
      <textarea id="textarea"></textarea>
      <div id="editable" contenteditable="true">Editable</div>
      <div id="role-button" role="button">Role button</div>
      <div id="role-option" role="option">Role option</div>
    </div>

    <div id="tree-node" role="treeitem" tabindex="0" cacSpaceToggle (cacSpaceToggle)="treeToggle()">
      <span id="tree-label">Node label</span>
      <input id="tree-checkbox" type="checkbox" />
    </div>

    <input id="search" cacSpaceToggle (cacSpaceToggle)="searchToggle()" [cacSpaceToggleSuppressed]="suppressed" />
  `,
})
class SpaceToggleHostComponent {
  toggleCount = 0;
  treeToggleCount = 0;
  searchToggleCount = 0;
  suppressed = false;

  toggle() {
    this.toggleCount++;
  }

  treeToggle() {
    this.treeToggleCount++;
  }

  searchToggle() {
    this.searchToggleCount++;
  }
}

describe('SpaceToggleDirective', () => {
  let fixture: ComponentFixture<SpaceToggleHostComponent>;
  let host: SpaceToggleHostComponent;
  let root: HTMLElement;
  let row: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SpaceToggleHostComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(SpaceToggleHostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();

    root = fixture.nativeElement as HTMLElement;
    row = element('#row');
    row.focus();
  });

  function element(selector: string): HTMLElement {
    const found = root.querySelector<HTMLElement>(selector);

    if (!found) throw new Error(`Expected an element matching ${selector}`);

    return found;
  }

  function expectNotToggled(event: KeyboardEvent): void {
    expect(host.toggleCount).toBe(0);
    expect(host.treeToggleCount).toBe(0);
    expect(host.searchToggleCount).toBe(0);
    expect(event.defaultPrevented).toBe(false);
  }

  function press(key: string, options: KeyboardEventInit = {}, target: Element = row): KeyboardEvent {
    const event = new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
      ...options,
    });

    target.dispatchEvent(event);

    return event;
  }

  it('runs the host toggle once for Space and prevents the page default', () => {
    const event = press(' ');

    expect(host.toggleCount).toBe(1);
    expect(event.defaultPrevented).toBe(true);
  });

  const modifiedSpaceCases: Array<[string, keyof KeyboardEventInit]> = [
    ['Shift', 'shiftKey'],
    ['Ctrl', 'ctrlKey'],
    ['Alt', 'altKey'],
    ['Cmd', 'metaKey'],
  ];

  it.each(modifiedSpaceCases)('does not toggle when %s is held with Space', (_name, modifier) => {
    expectNotToggled(press(' ', { [modifier]: true }));
  });

  it.each(['Enter', 'a', 'ArrowDown', 'Escape', 'Tab'])('does not toggle or touch the default for %s', (key) => {
    expectNotToggled(press(key));
  });

  const interactiveDescendants: Array<[string, string]> = [
    ['button', '#button'],
    ['link', '#link'],
    ['input', '#input'],
    ['select', '#select'],
    ['textarea', '#textarea'],
    ['contenteditable', '#editable'],
    ['role=button', '#role-button'],
    ['role=option', '#role-option'],
  ];

  it.each(interactiveDescendants)('leaves Space to an interactive %s inside the row', (_name, selector) => {
    expectNotToggled(press(' ', {}, element(selector)));
  });

  it('toggles when Space comes from ordinary content inside the row', () => {
    const label = element('#label');

    const event = press(' ', {}, label);

    expect(host.toggleCount).toBe(1);
    expect(event.defaultPrevented).toBe(true);
  });

  it('toggles when the host is itself an interactive element', () => {
    const event = press(' ', {}, element('#search'));

    expect(host.searchToggleCount).toBe(1);
    expect(event.defaultPrevented).toBe(true);
  });

  it('toggles a role=treeitem host from Space on its ordinary content', () => {
    const event = press(' ', {}, element('#tree-label'));

    expect(host.treeToggleCount).toBe(1);
    expect(event.defaultPrevented).toBe(true);
  });

  it('leaves Space to a checkbox inside a role=treeitem host', () => {
    expectNotToggled(press(' ', {}, element('#tree-checkbox')));
  });

  it('neither toggles nor prevents the default on a suppressed host', () => {
    host.suppressed = true;
    fixture.detectChanges();

    expectNotToggled(press(' '));
  });
});
