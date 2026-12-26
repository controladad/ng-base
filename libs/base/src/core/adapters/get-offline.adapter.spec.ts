import { firstValueFrom, of } from 'rxjs';
import { DataGetRequest, DataGetResponse } from '../interfaces';
import { GetOfflineAdapter } from './get-offline.adapter';

type Row = {
  id: number;
  externalId?: number | boolean | string | null;
  tags?: string[];
  nested?: {
    externalId?: number | null;
  };
};

async function queryRows<T>(rows: T[], options: Omit<DataGetRequest, 'pagination'>): Promise<T[]> {
  const adapter = GetOfflineAdapter(of(rows));
  const response = await firstValueFrom(adapter({ ...options, pagination: { page: 1, size: 100 } }));
  return Array.isArray(response) ? response : (response as DataGetResponse<T>).data;
}

describe('GetOfflineAdapter contains filter', () => {
  const rows: Row[] = [
    { id: 1, externalId: 701 },
    { id: 2, externalId: 70 },
    { id: 3, externalId: 8070 },
    { id: 4, externalId: 12 },
  ];

  it('matches numeric row values converted to strings', async () => {
    const result = await queryRows(rows, {
      filters: [{ key: 'externalId', value: '70', type: 'contains' }],
    });

    expect(result.map((row) => row.id)).toEqual([1, 2, 3]);
  });

  it('matches boolean row values converted to strings', async () => {
    const booleanRows: Row[] = [
      { id: 1, externalId: true },
      { id: 2, externalId: false },
    ];

    const result = await queryRows(booleanRows, {
      filters: [{ key: 'externalId', value: 'ru', type: 'contains' }],
    });

    expect(result.map((row) => row.id)).toEqual([1]);
  });

  it('matches string row values', async () => {
    const stringRows: Row[] = [
      { id: 1, externalId: 'AB-7010' },
      { id: 2, externalId: 'zz-12' },
    ];

    const result = await queryRows(stringRows, {
      filters: [{ key: 'externalId', value: '701', type: 'contains' }],
    });

    expect(result.map((row) => row.id)).toEqual([1]);
  });

  it('never matches null or undefined row values for a non-empty search', async () => {
    const nullableRows: Row[] = [
      { id: 1, externalId: null },
      { id: 2, externalId: undefined },
      { id: 3, externalId: 701 },
    ];

    const result = await queryRows(nullableRows, {
      filters: [{ key: 'externalId', value: '70', type: 'contains' }],
    });

    expect(result.map((row) => row.id)).toEqual([3]);
  });

  it('preserves array membership semantics for array row values', async () => {
    const arrayRows: Row[] = [
      { id: 1, tags: ['alpha', 'beta'] },
      { id: 2, tags: ['beta', 'gamma'] },
      { id: 3, tags: [] },
    ];

    const singleTerm = await queryRows(arrayRows, {
      filters: [{ key: 'tags', value: 'alpha', type: 'contains' }],
    });
    expect(singleTerm.map((row) => row.id)).toEqual([1]);

    const multiTerm = await queryRows(arrayRows, {
      filters: [{ key: 'tags', value: ['alpha', 'beta'], type: 'contains' }],
    });
    expect(multiTerm.map((row) => row.id)).toEqual([1]);
  });

  it('imposes no constraint for an empty or cleared filter value', async () => {
    const emptyString = await queryRows(rows, {
      filters: [{ key: 'externalId', value: '', type: 'contains' }],
    });
    expect(emptyString.map((row) => row.id)).toEqual([1, 2, 3, 4]);

    const undefinedValue = await queryRows(rows, {
      filters: [{ key: 'externalId', value: undefined, type: 'contains' }],
    });
    expect(undefinedValue.map((row) => row.id)).toEqual([1, 2, 3, 4]);

    const whitespaceOnly = await queryRows(rows, {
      filters: [{ key: 'externalId', value: '   ', type: 'contains' }],
    });
    expect(whitespaceOnly.map((row) => row.id)).toEqual([1, 2, 3, 4]);
  });

  it('ignores surrounding whitespace in the filter value', async () => {
    const result = await queryRows(rows, {
      filters: [{ key: 'externalId', value: ' 70 ', type: 'contains' }],
    });

    expect(result.map((row) => row.id)).toEqual([1, 2, 3]);
  });

  it('never matches a missing path for a non-empty search', async () => {
    const missingRows: Row[] = [
      { id: 1 },
      { id: 2, nested: {} },
      { id: 3, nested: { externalId: null } },
      { id: 4, nested: { externalId: 701 } },
    ];

    const result = await queryRows(missingRows, {
      filters: [{ key: 'nested.externalId', value: '70', type: 'contains' }],
    });

    expect(result.map((row) => row.id)).toEqual([4]);
  });
});
