import { Directive, ElementRef, EventEmitter, HostListener, inject, Input, Output } from '@angular/core';

/**
 * Elements inside a list row that own the Space key themselves. A key event
 * coming from one of these must reach its native handler (and the page default)
 * instead of toggling the row around it.
 */
const INTERACTIVE_DESCENDANT_SELECTOR = [
  'a[href]',
  'button',
  'input',
  'select',
  'textarea',
  'summary',
  '[contenteditable]:not([contenteditable="false"])',
  '[role="button"]',
  '[role="checkbox"]',
  '[role="combobox"]',
  '[role="link"]',
  '[role="listbox"]',
  '[role="menu"]',
  '[role="menuitem"]',
  '[role="menuitemcheckbox"]',
  '[role="menuitemradio"]',
  '[role="option"]',
  '[role="radio"]',
  '[role="searchbox"]',
  '[role="slider"]',
  '[role="spinbutton"]',
  '[role="switch"]',
  '[role="tab"]',
  '[role="textbox"]',
  '[role="treeitem"]',
].join(', ');

/**
 * The single definition of what Space means on a focused list row: run the
 * host's toggle once and stop the page from scrolling. Space combined with a
 * modifier, any other key, and key events that originate from an interactive
 * descendant are all left untouched.
 *
 * The host supplies the toggle through the `cacSpaceToggle` output and may
 * silence the directive with `cacSpaceToggleSuppressed`, for rows whose Space
 * must keep its default meaning (such as a search box that already has text).
 * Without a bound toggle the directive does nothing at all and leaves Space to
 * the page.
 */
@Directive({
  selector: '[cacSpaceToggle]',
  standalone: true,
})
export class SpaceToggleDirective {
  /** Runs once for every unmodified Space keydown on the host. */
  @Output('cacSpaceToggle') readonly spaceToggle = new EventEmitter<void>();

  /** When true the directive neither toggles nor prevents the page default. */
  @Input() cacSpaceToggleSuppressed = false;

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  @HostListener('keydown', ['$event'])
  handleKeydown(event: KeyboardEvent): void {
    if (!this.isToggleRequest(event)) return;

    event.preventDefault();
    this.spaceToggle.emit();
  }

  private isToggleRequest(event: KeyboardEvent): boolean {
    if (event.key !== ' ') return false;
    if (event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return false;
    if (this.cacSpaceToggleSuppressed) return false;
    if (!this.spaceToggle.observed) return false;

    return !this.comesFromInteractiveDescendant(event);
  }

  private comesFromInteractiveDescendant(event: KeyboardEvent): boolean {
    const host = this.host.nativeElement;
    const target = event.target;

    if (!(target instanceof Element) || target === host || !host.contains(target)) return false;

    // Walk only the ancestors between the target and the host. The host itself may
    // legitimately be interactive (a search box, a [role="treeitem"] node), and that
    // must not stop Space from toggling it.
    let element: Element | null = target;
    while (element && element !== host) {
      if (element.matches(INTERACTIVE_DESCENDANT_SELECTOR)) return true;
      element = element.parentElement;
    }

    return false;
  }
}
