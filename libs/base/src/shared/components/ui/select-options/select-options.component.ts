import {
  AfterViewInit,
  Component,
  DestroyRef,
  ElementRef,
  EventEmitter,
  inject,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  signal,
  SimpleChanges,
  ViewChild,
} from '@angular/core';
import {
  BehaviorSubject,
  debounce,
  debounceTime,
  distinctUntilChanged,
  fromEvent,
  map,
  Observable,
  of,
  startWith,
  Subscription,
  tap,
  timer,
} from 'rxjs';
import { MatMenuModule, MatMenuTrigger } from '@angular/material/menu';
import { AsyncPipe } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { merge } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { OverlayRef } from '@angular/cdk/overlay';
import { Directionality } from '@angular/cdk/bidi';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { CacCheckboxComponent } from '../checkbox';
import { ArrayHelper, ItemRecord, ItemRecords$ } from '../../../../core';
import { SelectionModel } from '../../../classes';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { CacChipsGroupComponent } from '../chips-group';
import { CacChipsComponent } from '../chips';
// Imported from its own file rather than the directives barrel: loading the barrel
// here (from the components barrel graph) leaves the field component undefined.
import { SpaceToggleDirective } from '../../../directives/space-toggle.directive';
import { formControl, FormControlExtended, isFormControlExtended } from '@al00x/forms';

interface SelectItem<T> extends ItemRecord<T> {
  optional?: boolean;
  type?: 'selectAll';
  // Depth in the tree-select hierarchy (0 for top-level items).
  depth?: number;
}

// Min is used when the given items are Array
const FILTER_DEBOUNCE_MIN = 50;
// Max is used when the given items are Observable
const FILTER_DEBOUNCE_MAX = 250;

// TODO: Fix role & permissions

@Component({
  selector: 'cac-select-options',
  standalone: true,
  imports: [
    MatMenuModule,
    AsyncPipe,
    MatProgressSpinnerModule,
    ReactiveFormsModule,
    MatIconModule,
    CacCheckboxComponent,
    MatButtonModule,
    MatButtonToggleModule,
    CacChipsGroupComponent,
    CacChipsComponent,
    SpaceToggleDirective,
  ],
  templateUrl: './select-options.component.html',
  styleUrls: ['./select-options.component.scss'],
})
export class CacSelectOptionsComponent<T> implements OnChanges, AfterViewInit, OnDestroy {
  destroyRef = inject(DestroyRef);
  private readonly directionality = inject(Directionality);

  readonly SEARCH_OR_ADD_TEXT = $localize`:@@base.ui.select.searchOrAddValue:Search Or Add A Value...`;
  readonly SEARCH_TEXT = $localize`:@@base.ui.select.search:Search In Items ...`;
  readonly N_ITEMS_SELECTED_TEXT = $localize`:@@base.ui.select.nItemsSelected:Item(s) Selected`;
  readonly CHOOSE_OPTIONAL_VALUE_TEXT = $localize`:@@base.ui.select.chooseOptionalValue:Choose Optional Value:`;
  readonly LOADING_TEXT = $localize`:@@base.ui.select.loading:Loading..`;
  readonly NO_ITEMS_AVAILABLE_TEXT = $localize`:@@base.ui.select.noItemsAvailable:No Matching Items Found.`;

  @ViewChild('Trigger') trigger!: MatMenuTrigger;
  @ViewChild('Wrapper') wrapperEl!: ElementRef<HTMLDivElement>;
  @ViewChild('FilterInput') filterInputEl?: ElementRef<HTMLInputElement>;
  @ViewChild('Panel') panelEl!: ElementRef<HTMLDivElement>;
  @ViewChild('Container') containerEl!: ElementRef<HTMLDivElement>;

  @Input() control: FormControlExtended = formControl(null);
  @Input() items?: ItemRecords$<T, any> | undefined;
  @Input() requiredCharactersForFilter = 1;
  @Input() filterStrategy: 'startWith' | 'includes' = 'includes';
  // Can select a value that doesn't exist in the list.
  @Input() optional?: boolean;
  @Input() searchable?: boolean;
  @Input() menuClass?: string;
  @Input() multiple?: boolean;
  @Input() showIcons?: boolean;
  @Input() categories?: ItemRecords$<string | number, any> | undefined;
  // Renders the items as a tree-select panel. With flat items it behaves like a regular select.
  @Input() tree = false;

  @Output() menuClosed = new EventEmitter();
  @Output() onSelect = new EventEmitter<T>();
  @Output() onKeydown = new EventEmitter<KeyboardEvent>();
  @Output() onMultiSelect = new EventEmitter<ItemRecord<T>[]>();

  originalItems$ = new BehaviorSubject<ItemRecord<T>[] | undefined>(undefined);
  categories$ = new BehaviorSubject<ItemRecord<string | number>[] | undefined>(undefined);
  filteredItems$ = new BehaviorSubject<SelectItem<T>[] | undefined>(undefined);
  itemsUpdateSub = new Subscription();
  categoriesUpdateSub = new Subscription();
  controlSub = new Subscription();
  customInputSub = new Subscription();

  public currentItemControl = formControl<SelectItem<T> | null | undefined>(undefined);
  public filterControl = formControl('');
  public categoryControl = formControl<string | number | undefined>(undefined);

  public isLoading$ = this.originalItems$.pipe(map((t) => t === undefined));
  isClosing = false;
  isOpening = false;

  private _initialValue?: T;
  private _instanceOfItems?: 'array' | 'observable';
  private _recentOptionalItems: SelectItem<T>[] = [];
  private _customInput?: HTMLInputElement;
  // Values of the tree-select items whose children are currently expanded.
  private _expandedValues = new Set<T>();
  // Remembers that the tree list last computed was narrowed by a search term.
  private _searchNarrowedTree = false;
  protected _selectionModel = new SelectionModel<SelectItem<any>>(undefined, true, undefined, (o) => {
    if (this.tree) return o.value;
    return o.label;
    // const val = o.value;
    // if (typeof val === 'boolean') return val ? BOOLEAN_TRUE : BOOLEAN_FALSE;
    // else if (val === null) return NULL_VALUE;
    // return val;
  });

  currentFocusIndex = signal(-1);
  protected _showingOptionalValue = signal(false);

  constructor() {
    this.currentItemControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((item) => {
      if (this.multiple) {
        const items = ((item as any) ?? []) as ItemRecord<T>[];
        this.control.setDisplayText(this.multipleDisplayText(items));
        this.control.setSelectedItems(items);
      } else {
        this.control.setDisplayText(this.singleDisplayText(item));
        this.control.setSelectedItems(item ? [item] : []);
      }
    });

    merge(
      this.originalItems$,
      this.filterControl.valueChanges.pipe(
        distinctUntilChanged(),
        debounce((v) =>
          v ? timer(this._instanceOfItems === 'observable' ? FILTER_DEBOUNCE_MAX : FILTER_DEBOUNCE_MIN) : of(v),
        ),
      ),
      this.categoryControl.valueChanges.pipe(distinctUntilChanged(), debounceTime(FILTER_DEBOUNCE_MIN)),
    )
      .pipe(
        takeUntilDestroyed(),
        debounceTime(10),
        map(() => this.computeItems()),
      )
      .subscribe((list) => {
        if (this.isClosing) return;
        this.filteredItems$.next(list);
        if (this.isOpening) {
          this.isOpening = false;
          this.updateFocusIndex();
        } else {
          this.setFocusIndex(list?.length ? list[0].value : undefined);
        }
      });
  }

  ngAfterViewInit() {
    this.trigger.menuClosed.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.prepareClose();
    });
    this.trigger.menuOpened.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      setTimeout(() => {
        if (this._customInput) {
          this._customInput.focus();
        } else if (this.filterInputEl?.nativeElement) {
          this.filterInputEl.nativeElement.focus();
        } else {
          this.panelEl.nativeElement.focus();
        }
      }, 75);
    });
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['items']) {
      this.itemsUpdateSub?.unsubscribe();
      this.originalItems$.next(undefined);
      this._instanceOfItems = this.items instanceof Observable ? 'observable' : 'array';
      const updateItems$ = this.items
        ? (this.items instanceof Observable ? this.items : of(this.items)).pipe(
            tap(() => {
              this.originalItems$.next(undefined);
            }),
            tap((result) => {
              if (result instanceof Array) {
                this.originalItems$.next(result);
                this.setCurrentItemByValue(this._initialValue ?? this.control.value);
              }
            }),
          )
        : undefined;

      this.itemsUpdateSub = updateItems$ ? updateItems$.subscribe() : new Subscription();
    }
    if (changes['control']) {
      this.controlSub?.unsubscribe();
      this._initialValue = this.control.value;
      this.controlSub = this.control.valueChanges.pipe(startWith(this.control.value)).subscribe((value) => {
        if (this.trigger?.menuOpen && !!this._customInput) return;
        this.setCurrentItemByValue(value);
      });
      this.controlSub.add(
        this.control.status$.pipe(debounceTime(1)).subscribe((status) => {
          if (this.control.dirty) {
            this.filterControl.markAsDirty();
          }
          if (this.control.touched) {
            this.filterControl.markAsTouched();
          }
          if (status === 'INVALID' && (this.control.touched || this.control.dirty)) {
            this.filterControl.setValidators(this.control.validator);
          } else {
            this.filterControl.setValidators(null);
          }
          this.filterControl.updateValueAndValidity();
        }),
      );
    }
    if (changes['categories']) {
      this.categoriesUpdateSub?.unsubscribe();
      this.categories$.next(undefined);
      const updateItems$ = this.categories
        ? (this.categories instanceof Observable ? this.categories : of(this.categories)).pipe(
            tap(() => {
              this.categories$.next(undefined);
            }),
            tap((result) => {
              if (result instanceof Array) {
                this.categories$.next(result);
              }
            }),
          )
        : undefined;

      this.categoriesUpdateSub = updateItems$ ? updateItems$.subscribe() : new Subscription();
    }
  }

  ngOnDestroy() {
    this.controlSub?.unsubscribe();
    this.itemsUpdateSub?.unsubscribe();
    this.categoriesUpdateSub?.unsubscribe();
    this.customInputSub?.unsubscribe();
  }

  isExpanded(item: SelectItem<T>) {
    return this._expandedValues.has(item.value);
  }

  // Expands or collapses exactly one level of the hierarchy.
  private toggleExpanded(item: SelectItem<T>, e?: Event) {
    e?.stopPropagation();
    e?.preventDefault();
    this.setExpanded(item, !this._expandedValues.has(item.value));
  }

  protected onItemClick(item: SelectItem<T>, e: MouseEvent) {
    const target = e.target as HTMLElement | null;
    if (this.tree && target?.closest('.tree-toggle')) {
      this.toggleExpanded(item, e);
      return;
    }
    this.selectItem(item, e);
  }

  private setFocusedExpanded(expanded: boolean) {
    const item = this.indexToItem(this.currentFocusIndex());
    return item ? this.setExpanded(item, expanded) : false;
  }

  private setExpanded(item: SelectItem<T>, expanded: boolean) {
    if (item.disabled || !item.children?.length || this.isFiltering()) return false;

    if (expanded) {
      if (this._expandedValues.has(item.value)) return false;
      this._expandedValues.add(item.value);
    } else {
      if (!this._expandedValues.has(item.value)) return false;
      // Collapsing resets the whole subtree so re-expanding starts one level deep.
      this.collapseSubtree(item);
    }
    this.filteredItems$.next(this.computeItems());
    this.setFocusIndex(item.value);
    return true;
  }

  private collapseSubtree(item: ItemRecord<T>) {
    this._expandedValues.delete(item.value);
    item.children?.forEach((child) => this.collapseSubtree(child));
  }

  // While a search narrows the tree, expansion is derived from the matches and toggles are hidden.
  protected isFiltering() {
    return this.isSearchActive(this.searchTerm());
  }

  // The active search term, normalized for matching.
  private searchTerm() {
    return (this.filterControl.value ?? '').replace(/_/gi, '').toLowerCase();
  }

  private isSearchActive(term: string) {
    return term.length >= this.requiredCharactersForFilter;
  }

  // Indentation grows by one step per hierarchy level, using a logical property so RTL mirrors it.
  itemIndent(item: SelectItem<T>) {
    const depth = item.depth ?? 0;
    return depth ? `${0.75 + depth * 1.25}rem` : null;
  }

  // A tree parent is indeterminate while some, but not all, of its enabled descendants are ticked.
  isIndeterminate(item: SelectItem<T>) {
    if (!this.multiple || !this.tree || !item.children?.length) return false;

    const descendants = this.enabledDescendants(item);
    if (!descendants.length) return false;

    const selectedCount = descendants.filter((child) => this._selectionModel.isSelected(child)).length;
    return selectedCount > 0 && selectedCount < descendants.length;
  }

  selectItem(item: SelectItem<T>, e?: MouseEvent) {
    e?.stopPropagation();
    e?.preventDefault();
    if (item.type) {
      this.invokeTypedItemAction(item);
      return;
    }
    if (this.tree && item.disabled) return;
    if (this.currentItemControl.value?.value === item.value && !this.multiple) {
      this.close();
    }

    this.markAsDirty();
    this.setFocusIndex(item.value);

    if (this.multiple) {
      if (item.optional) {
        this._recentOptionalItems.push(item);
      }
      if (this.tree) {
        this.toggleTreeSelection(item);
      } else {
        this._selectionModel.toggle(item);
      }
      const items = this._selectionModel.selected() as any;
      this.currentItemControl.setValue(items);
      this.onMultiSelect.emit(items);
    } else {
      if (item.optional) {
        this._recentOptionalItems = [item];
      }
      this.isClosing = true;
      this.currentItemControl.setValue(item);
      this.onSelect.emit(item.value);
      this.close();
    }
  }

  selectFirstItem() {
    const visibleItems = this.filteredItems$.value;
    if (visibleItems && visibleItems.length > 0) {
      this.selectItem(visibleItems[0]);
    }
  }

  selectFocusedItem() {
    const item = this.indexToItem(this.currentFocusIndex());
    if (!item) {
      this.close();
      return;
    }
    this.selectItem(item);
  }

  open() {
    if (this.control.disabled) return;
    if (isFormControlExtended(this.control) && this.control.readonly) return;
    if (this.trigger.menuOpen) return;

    this.isClosing = false;
    this.isOpening = true;
    this.filterControl.reset();
    this.categoryControl.reset();
    this.revealSelectedItems();
    this.filteredItems$.next(this.computeItems());
    this.updateSelectionModel();
    this.currentFocusIndex.set(this.itemToIndex(this.control.value));

    this.trigger.openMenu();

    // @ts-ignore
    const menuOverlayElement = this.trigger._overlayRef._pane as HTMLElement;
    (menuOverlayElement.children.item(0)! as HTMLElement).style.width = `${this.wrapperEl.nativeElement.offsetWidth}px`;

    setTimeout(() => {
      this.scrollToFocusedIndex();
      // this.scrollIntoSelectedOption();
    }, 8);

    // ... manual positioning of the menu
    setTimeout(() => {
      // @ts-ignore
      const overlay: OverlayRef = this.trigger._overlayRef;
      // @ts-ignore
      const positionStrategy: any = overlay._positionStrategy;
      positionStrategy._isInitialRender = true;
      positionStrategy.apply();
    }, 9);
  }

  close() {
    this.isClosing = true;
    this.trigger.closeMenu();
    this.prepareClose();
  }

  focusNextItem() {
    const length = (this.filteredItems$.value ?? []).length;
    let newIndex = this.currentFocusIndex() + 1;
    if (newIndex >= length) {
      newIndex = 0;
    }
    this.currentFocusIndex.set(newIndex);
    this.focusFocusedRow();
    this.scrollToFocusedIndex();
  }
  focusPrevItem() {
    let newIndex = this.currentFocusIndex() - 1;
    if (newIndex === -1) {
      const length = (this.filteredItems$.value ?? []).length;
      newIndex = length - 1;
    }
    this.currentFocusIndex.set(newIndex);
    this.focusFocusedRow();
    this.scrollToFocusedIndex();
  }

  // Moves DOM focus to the highlighted row so native activation (Space) selects that row.
  private focusFocusedRow() {
    const container = this.containerEl?.nativeElement;
    const row = container?.children.item(this.currentFocusIndex()) as HTMLElement | null;
    if (row && !row.hasAttribute('disabled')) {
      row.focus();
    } else {
      // Disabled rows cannot receive focus; keep keyboard events on the panel so Space stays a no-op.
      this.panelEl?.nativeElement.focus();
    }
  }

  // The one place where Space means two things. In this popover Space selects the
  // highlighted option, like Enter, but only while the search box is empty: once the
  // user has typed, Space must stay a character so multi-word Location names and
  // Location paths can still be searched. The raw contents are checked on purpose —
  // any typed character keeps Space a character, even before the search min length.
  protected hasFilterText() {
    return !!(this.filterControl.value ?? '').length;
  }

  onFilterKeyDown(e: KeyboardEvent) {
    if (!this.trigger.menuOpen) return;

    e.stopPropagation();

    if (e.key === 'Enter') {
      e.preventDefault();
      this.selectFocusedItem();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      this.focusPrevItem();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      this.focusNextItem();
    } else if (e.key === 'ArrowRight' && this.tree && !this.isFiltering()) {
      if (this.setFocusedExpanded(this.directionality.value !== 'rtl')) e.preventDefault();
    } else if (e.key === 'ArrowLeft' && this.tree && !this.isFiltering()) {
      if (this.setFocusedExpanded(this.directionality.value === 'rtl')) e.preventDefault();
    } else if (e.key === 'Escape') {
      this.close();
    } else if (e.key === 'Tab') {
      this.close();
    }
  }

  // We use to set a custom element for focussing after the menu is opened
  setElementToFocus(el: HTMLInputElement) {
    this.customInputSub?.unsubscribe();
    this._customInput = el;
    this.customInputSub = new Subscription();
    this.customInputSub.add(
      fromEvent<KeyboardEvent>(el, 'keydown').subscribe((e) => {
        this.onFilterKeyDown(e);
      }),
    );
    this.customInputSub.add(
      fromEvent(el, 'input').subscribe(() => {
        const value = 'actualValue' in el ? (el.actualValue as string) : el.value;
        this.filterControl.setValue(value);
      }),
    );
  }

  private computeItems(): SelectItem<T>[] | undefined {
    const originalItems = this.originalItems$.value;
    // let items = originalItems ? this.role.filterItemRecords(originalItems) : undefined;
    let items = originalItems;
    items = items?.concat(this._recentOptionalItems);
    if (this.categoryControl.value !== undefined && this.categoryControl.value !== null) {
      items = items?.filter((t) => t.category === this.categoryControl.value);
    }

    // Nested tree nodes are selectable too, so every level participates in the selection model.
    this._selectionModel.setItems(this.tree ? this.flattenTree(items ?? []) : (items ?? []));
    const term = this.searchTerm();

    if (this.tree) {
      if (this.isSearchActive(term)) {
        this._searchNarrowedTree = true;
      } else if (this._searchNarrowedTree) {
        // Leaving the search returns to the collapsed top-level view.
        this._searchNarrowedTree = false;
        this._expandedValues.clear();
      }
    }

    let result: SelectItem<T>[] | undefined = undefined;
    if (!items) {
      result = undefined;
    } else if (items.length === 0) {
      result = [];
    } else if (this.tree) {
      result = this.isSearchActive(term) ? this.matchingTreeItems(items, term, 0) : this.expandedTreeItems(items, 0);
    } else if (!this.isSearchActive(term)) {
      result = [...items];
    } else {
      result = items.filter((t) => this.itemMatchesTerm(t, term));
    }

    this._showingOptionalValue.set(false);
    if (this.optional && term.length > 0 && result && result.length === 0) {
      result.push({
        label: `${term}`,
        value: term as never,
        optional: true,
      });
      this._showingOptionalValue.set(true);
    }

    if (this.multiple && term.length === 0) {
      result?.unshift({
        label: $localize`:@@base.ui.select.selectAll:Select All`,
        value: undefined as never,
        type: 'selectAll',
      });
    }

    return result;
  }

  // Collapsed hierarchy: only expanded branches render their children.
  private expandedTreeItems(items: ItemRecord<T>[], depth: number): SelectItem<T>[] {
    const result: SelectItem<T>[] = [];
    for (const item of items) {
      result.push({ ...item, depth });
      if (item.children?.length && this._expandedValues.has(item.value)) {
        result.push(...this.expandedTreeItems(item.children, depth + 1));
      }
    }
    return result;
  }

  // Searching shows a node when it matches or leads to a match, so ancestors auto-expand.
  // Branches without a match are hidden, including non-matching children of a matched node.
  private matchingTreeItems(items: ItemRecord<T>[], term: string, depth: number): SelectItem<T>[] {
    const result: SelectItem<T>[] = [];
    for (const item of items) {
      const matchingChildren = this.matchingTreeItems(item.children ?? [], term, depth + 1);
      if (!this.labelMatchesTerm(item, term) && !matchingChildren.length) continue;
      result.push({ ...item, depth }, ...matchingChildren);
    }
    return result;
  }

  // Tree search matches the item label only, as the location hierarchy defines it.
  private labelMatchesTerm(item: ItemRecord<T>, term: string) {
    const label = item.label.toLowerCase();
    return this.filterStrategy === 'includes' ? label.includes(term) : label.startsWith(term);
  }

  private flattenTree(items: ItemRecord<T>[], depth = 0): SelectItem<T>[] {
    const result: SelectItem<T>[] = [];
    for (const item of items) {
      result.push({ ...item, depth });
      if (item.children?.length) {
        result.push(...this.flattenTree(item.children, depth + 1));
      }
    }
    return result;
  }

  // Ticking a branch selects the item and every enabled descendant; unticking clears the whole branch.
  private toggleTreeSelection(item: SelectItem<T>) {
    const branch = [item, ...this.enabledDescendants(item)];

    if (this._selectionModel.isSelected(item)) {
      this._selectionModel.deselect(...branch);
      return;
    }

    // Replace any already-selected entries for these values so ids never appear twice.
    const branchIds = new Set(branch.map((node) => node.value));
    const kept = this._selectionModel.selected().filter((selected) => !branchIds.has(selected.value));
    this._selectionModel.set(...kept, ...branch);
  }

  // Descendants that can actually be selected; disabled nodes are skipped at every level.
  private enabledDescendants(item: ItemRecord<T>): ItemRecord<T>[] {
    const result: ItemRecord<T>[] = [];
    for (const child of item.children ?? []) {
      if (!child.disabled) result.push(child);
      result.push(...this.enabledDescendants(child));
    }
    return result;
  }

  private itemMatchesTerm(item: ItemRecord<T>, term: string) {
    const label = item.label.toLowerCase();
    const additional = item.additionalData?.toLowerCase();
    return this.filterStrategy === 'includes'
      ? label.includes(term) || !!additional?.includes(term)
      : label.startsWith(term) || !!additional?.startsWith(term);
  }

  // Reopening with a value expands its ancestors so the selected node is visible.
  private revealSelectedItems() {
    this._expandedValues.clear();
    if (!this.tree) return;

    const roots = this.originalItems$.value ?? [];
    const value = this.control.value;
    const values: T[] = value instanceof Array ? value : value === null || value === undefined ? [] : [value];
    for (const selectedValue of values) {
      const path = this.findPathToValue(roots, selectedValue);
      path?.slice(0, -1).forEach((node) => this._expandedValues.add(node.value));
    }
  }

  private findPathToValue(items: ItemRecord<T>[], value: T): ItemRecord<T>[] | undefined {
    for (const item of items) {
      if (item.value === value) return [item];
      const childPath = item.children?.length ? this.findPathToValue(item.children, value) : undefined;
      if (childPath) return [item, ...childPath];
    }
    return undefined;
  }

  private findItemByValue(items: ItemRecord<T>[], value: T): ItemRecord<T> | undefined {
    for (const item of items) {
      if (item.value === value) return item;
      const child = item.children?.length ? this.findItemByValue(item.children, value) : undefined;
      if (child) return child;
    }
    return undefined;
  }

  private invokeTypedItemAction(item: SelectItem<T>) {
    this.markAsDirty();

    if (item.type === 'selectAll') {
      this._selectionModel.toggleAll();
      const items = this._selectionModel.selected() as any;
      this.currentItemControl.setValue(items);
      this.onMultiSelect.emit(items);
    }
  }

  private scrollToFocusedIndex() {
    if (!this.containerEl?.nativeElement) return;

    const container = this.containerEl.nativeElement;
    const childrenCount = container.children.length;
    const focusedEl = container.children.item(this.currentFocusIndex()) as HTMLDivElement;
    if (this.currentFocusIndex() >= childrenCount) {
      container.scrollTop = container.scrollHeight;
    } else if (focusedEl && container.scrollHeight > container.clientHeight) {
      container.scrollTop = focusedEl.offsetTop - 160;
    }
  }

  private setFocusIndex(value: T | undefined | null) {
    if (value !== undefined) {
      this.currentFocusIndex.set(this.itemToIndex(value));
    } else {
      this.currentFocusIndex.set(0);
    }
  }

  // This is used when the visible list is updated, and the indexes are recalculated
  private updateFocusIndex() {
    const currentValue = this.control.value;
    this.setFocusIndex(currentValue);
  }

  private itemToIndex(value: T | null) {
    const items = this.filteredItems$.value ?? [];
    const index = items.findIndex((t) => t.value === value);
    return index >= 0 ? index : 0;
  }

  private indexToItem(index: number) {
    if (index < 0) return undefined;
    const items = this.filteredItems$.value ?? [];
    return items.at(index);
  }

  private prepareClose() {
    this.isClosing = true;
    this.markAsTouched();
    const currentValue = this.control.value;

    if (this.multiple) {
      const newValue = this._selectionModel.selected().map((t) => t.value);
      if (currentValue instanceof Array) {
        if (!ArrayHelper.areEqual(currentValue, newValue)) {
          this.control.setValue(newValue);
        }
      } else {
        this.control.setValue(newValue);
      }
    } else {
      const newValue = this.currentItemControl.value?.value;
      if (currentValue !== newValue) {
        this.control.setValue(newValue);
      }
    }

    if (this._customInput) {
      this._customInput.blur();
    }

    this.menuClosed.emit();
    this.isClosing = false;
  }

  private setCurrentItemByValue(value: T | null | undefined, emitEvent = true) {
    let currentValue: any = this.valueTypeTransform(value);
    let currentItem: any;
    // Optional values live at the top level; selected values may be nested at any depth.
    const roots = [...(this.originalItems$.value ?? []), ...this._recentOptionalItems];

    if (value instanceof Array) {
      currentValue = this.multiple ? value : value.length ? value[0] : undefined;
    } else {
      currentValue = this.multiple && value !== undefined ? [value] : value;
    }

    if (this.multiple && currentValue !== undefined) {
      currentItem = [];
      for (const val of currentValue as any[]) {
        const item = this.findItemByValue(roots, val);
        if (item) {
          currentItem.push(item);
        }
      }
      // currentItem = items.filter((t) => currentValue?.includes(t.value));
      if (currentItem.length === 0) currentItem = undefined;
    } else {
      currentItem = this.findItemByValue(roots, currentValue);
    }

    if ((currentValue === null || currentValue === undefined || currentValue?.length === 0) && !currentItem) {
      this.currentItemControl.setValue(value as null, { emitEvent });
      return;
    }
    this.setFocusIndex(this.multiple ? currentValue?.at(0) : currentValue);
    this.currentItemControl.setValue(currentItem, { emitEvent });
    if (this.originalItems$.value !== undefined) {
      this._initialValue = undefined;
    }
  }

  private updateSelectionModel() {
    if (!this.multiple) return;

    this._selectionModel.set(...(this.currentItemControl.value ?? ([] as any)));
  }

  private markAsTouched() {
    this.control.markAsTouched();
    this.filterControl.markAsTouched();
    this.control.emitStatus();
  }

  private markAsDirty() {
    this.control.markAsDirty();
    this.filterControl.markAsDirty();
    this.control.emitStatus();
  }

  private singleDisplayText(item: SelectItem<T> | null | undefined) {
    if (!item) return '';
    return (this.tree ? item.displayLabel : undefined) ?? item.label ?? '';
  }

  private multipleDisplayText(items: ItemRecord<T>[]) {
    if (this.tree) {
      return items.length ? $localize`:@@base.ui.treeSelect.nSelected:${items.length}:count: selected` : '';
    }
    return items.map((t) => t.label).join(', ');
  }

  // Based on 'multiple' property, we convert our value between Array and Pure: T <=> T[]
  private valueTypeTransform(value: T | (T | null)[] | null | undefined) {
    if (value instanceof Array) {
      return this.multiple ? value : value.length ? value[0] : undefined;
    } else {
      return this.multiple && value !== undefined ? [value] : value;
    }
  }
}
