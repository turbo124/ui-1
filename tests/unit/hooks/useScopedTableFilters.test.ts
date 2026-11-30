import { createStore, Provider } from 'jotai';
import { createElement } from 'react';
import { act, create } from 'react-test-renderer';
import { expect, test } from 'vitest';
import {
  scopedTableFiltersAtom,
  useScopedTableFilters,
} from '$app/common/hooks/useScopedTableFilters';

test('a callback captured for a previous record cannot write into the newly active record', () => {
  const store = createStore();
  store.set(scopedTableFiltersAtom, { scopeId: 'record-a', tables: {} });
  let filters!: ReturnType<typeof useScopedTableFilters>;
  function Harness() {
    filters = useScopedTableFilters({ tableKey: 'invoices' });
    return null;
  }
  let renderer!: ReturnType<typeof create>;
  act(() => {
    renderer = create(
      createElement(Provider, { store }, createElement(Harness))
    );
  });
  const oldSave = filters.storeFilters;
  act(() => {
    store.set(scopedTableFiltersAtom, { scopeId: 'record-b', tables: {} });
  });
  act(() => oldSave({ filter: 'record a search' }));
  expect(store.get(scopedTableFiltersAtom)).toEqual({
    scopeId: 'record-b',
    tables: {},
  });
  act(() => filters.storeFilters({ filter: 'record b search' }));
  expect(store.get(scopedTableFiltersAtom)?.tables.invoices.filter).toBe(
    'record b search'
  );
  act(() => renderer.unmount());
});
