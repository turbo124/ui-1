import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import {
  assertUniqueDataTableColumns,
  getDataTableColumnKey,
  getDataTableColumnWidthKey,
} from '$app/common/helpers/data-table';
import { migrateColumnWidths } from '$app/common/hooks/useResizeColumn';

const path = '/api/v1/invoices';
test.each([
  ['invoices/common/hooks/useInvoiceColumns.tsx', 'client_id', 7],
  ['quotes/common/hooks.tsx', 'client_id', 7],
  ['credits/common/hooks.tsx', 'client_id', 7],
  ['recurring-invoices/common/hooks.tsx', 'amount', 2],
  ['expenses/common/hooks.tsx', 'amount', 2],
  ['recurring-expenses/common/hooks.tsx', 'amount', 2],
  ['tasks/common/hooks.tsx', 'rate', 2],
  ['clients/common/hooks/useClientColumns.tsx', 'id', 6],
])('actual column identities in %s are unique despite repeated fields', (file, id, count) => {
  const source = readFileSync(
    new URL(`../../../src/pages/${file}`, import.meta.url),
    'utf8'
  );
  const columns = [
    ...source.matchAll(/column:\s*'([^']+)',\s*id:\s*'([^']+)'/g),
  ].map((match) => ({ column: match[1], id: match[2] }));
  expect(columns.filter((column) => column.id === id)).toHaveLength(count);
  expect(() => assertUniqueDataTableColumns(columns)).not.toThrow();
});

test('unnamed columns use their field, and ambiguous display identities fail validation', () => {
  expect(getDataTableColumnKey({ id: 'number' })).toBe('number');
  expect(() =>
    assertUniqueDataTableColumns([
      { column: 'amount', id: 'amount' },
      { column: 'amount', id: 'balance' },
    ])
  ).toThrow('Duplicate data table display column: amount');
});

test('custom field identity survives duplicate labels, built-in label collisions and renames', () => {
  const columns = [
    { column: 'amount', id: 'amount' },
    { column: 'amount', id: 'custom_value1' },
    { column: 'amount', id: 'custom_value2' },
  ];
  expect(() => assertUniqueDataTableColumns(columns)).not.toThrow();
  expect(getDataTableColumnKey(columns[1])).toBe(
    getDataTableColumnKey({ column: 'renamed', id: 'custom_value1' })
  );
});

test('width keys separate table paths, display identities and reserved checkbox widths', () => {
  const keys = [
    getDataTableColumnWidthKey(path, 'amount'),
    getDataTableColumnWidthKey(path, 'net_amount'),
    getDataTableColumnWidthKey('/api/v1/quotes', 'amount'),
    getDataTableColumnWidthKey(path, 'leftCheckbox'),
    `${path}.leftCheckbox`,
    getDataTableColumnWidthKey(`${path}.amount`, 'a'),
    getDataTableColumnWidthKey(path, 'amount.a'),
  ];
  expect(new Set(keys).size).toBe(keys.length);
});

test('legacy widths seed independent display columns once without overriding saved widths or resets', () => {
  const amount = getDataTableColumnWidthKey(path, 'amount');
  const net = getDataTableColumnWidthKey(path, 'net_amount');
  const mappings = [amount, net].map((key) => ({
    key,
    legacyKey: `${path}.amount`,
  }));
  const before = { [`${path}.amount`]: 180 };
  const migrated = migrateColumnWidths(before, mappings);
  expect(before).toEqual({ [`${path}.amount`]: 180 });
  expect(migrated).toEqual({ ...before, [amount]: 180, [net]: 180 });
  const resized = {
    ...migrated,
    [amount]: 240,
    [net]: -1,
    [`${path}.amount`]: 300,
  };
  expect(migrateColumnWidths(resized, mappings)).toBe(resized);
});

test('missing legacy widths do not create storage writes; legacy resets migrate too', () => {
  const key = getDataTableColumnWidthKey(path, 'net_amount');
  const mappings = [{ key, legacyKey: `${path}.amount` }];
  const before = {};
  expect(migrateColumnWidths(before, mappings)).toBe(before);
  expect(migrateColumnWidths({ [`${path}.amount`]: -1 }, mappings)[key]).toBe(
    -1
  );
});
