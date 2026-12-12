import type { Observable } from 'rxjs';

export interface ItemRecord<T, U = unknown> {
  label: string;
  value: T;
  // Alt is used as an alternative to value. eg: item is refereed to as an index and name.
  alt?: U;
  icon?: string;
  disabled?: boolean;
  permission?: string;
  category?: number | string;
  // is used for searching and filtering (in addition to label)
  additionalData?: string;
  // Text shown in a closed single-value tree-select field when it differs from the item label.
  displayLabel?: string;
  // Nested items rendered by tree-select.
  children?: ItemRecord<T, U>[];
}

export type ItemRecords$<T, U = unknown> = Observable<ItemRecord<T, U>[] | undefined> | ItemRecord<T, U>[];

export type ItemToId<T> = (item: T) => string | number;

export type Class = { new (...args: any[]): any };

// Converts T[] type to T
export type Singleton<T> = T extends any[] ? T[number] : T;

export type AtLeast<T, K extends keyof T> = Partial<T> & Pick<T, K>;

// Apply partial to nested object
export type DeepPartial<T> = T extends object ? {
    [P in keyof T]?: DeepPartial<T[P]>;
} : T;
