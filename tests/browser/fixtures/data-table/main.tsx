import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createInstance } from 'i18next';
import { createStore, Provider } from 'jotai';
import { Profiler, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import { DataTable, type DataTableColumns } from '$app/components/DataTable';
import { DropdownElement } from '$app/components/dropdown/DropdownElement';
import { Table, Tbody, Td, Th, Thead, Tr } from '$app/components/tables';
import { requestTimings, sessionAtom } from './services';
import '../../../../src/resources/css/app.css';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, gcTime: Infinity } },
});
const store = createStore();
const i18n = createInstance();
const rowCount = Number(
  new URLSearchParams(window.location.search).get('rows') || 100
);
const filterTests = new URLSearchParams(window.location.search).has('filters');
const actionTests = new URLSearchParams(window.location.search).has('actions');
const dateColumns = [
  {
    column: 'field1',
    queryParameterKey: 'created_at',
    includeColumnNameInQuery: true,
  },
];
const columnFilters = [
  {
    column_id: 'field2',
    query_identifier: 'assigned_user_id',
    options: [{ label: 'Owner', value: 'owner' }],
  },
];
const metrics = {
  mounts: 0,
  unmounts: 0,
  formats: 0,
  commits: 0,
  renderMs: 0,
  writes: 0,
  actions: 0,
};
const customActions = Array.from(
  { length: 12 },
  (_, index) => (resource: { id: string }) => {
    metrics.actions++;
    return (
      <DropdownElement key={`action-${index}`}>
        Action {index} for {resource.id}
      </DropdownElement>
    );
  }
);
const originalSetItem = Storage.prototype.setItem;
Storage.prototype.setItem = function (key, value) {
  if (key === 'columnWidths') metrics.writes++;
  return originalSetItem.call(this, key, value);
};
function Cell({ value, id }: { value: string; id: string }) {
  useEffect(() => {
    metrics.mounts++;
    return () => {
      metrics.unmounts++;
    };
  }, []);
  return (
    <input
      data-cell={id}
      aria-label={id}
      defaultValue={value}
      style={{ width: 80 }}
    />
  );
}
function Fixture() {
  const [version, setVersion] = useState(0);
  const [permissions, setPermissions] = useState(true);
  const [scope, setScope] = useState('one');
  const [mirror, setMirror] = useState(false);
  const columns = useMemo<DataTableColumns>(
    () =>
      Array.from({ length: 10 }, (_, column) => ({
        id: `field${column}`,
        label: `Column ${column} v${version}`,
        format: (value, resource) => {
          metrics.formats++;
          return column === 0 ? (
            <Cell id={resource.id} value={String(value)} />
          ) : (
            <span>
              {String(value)} v{version}
            </span>
          );
        },
      })),
    [version]
  );
  return (
    <>
      <button onClick={() => queryClient.invalidateQueries()}>Refresh</button>
      <button onClick={() => setVersion((value) => value + 1)}>
        Change columns
      </button>
      <button onClick={() => setPermissions((value) => !value)}>
        Change permissions
      </button>
      <button
        onClick={() => setScope((value) => (value === 'one' ? 'two' : 'one'))}
      >
        Change scope
      </button>
      <button
        onClick={() =>
          store.set(sessionAtom, {
            company: { id: 'company-b' },
            user: { id: 'user-a', permissions: '' },
            permissions: '',
          })
        }
      >
        Change company
      </button>
      <button onClick={() => setMirror(true)}>Show mirror table</button>
      <button
        onClick={() => {
          i18n.addResourceBundle('fr', 'translation', {
            actions: 'Actions FR',
            edit: 'Modifier',
          });
          void i18n.changeLanguage('fr');
        }}
      >
        Change language
      </button>
      <Profiler
        id="table"
        onRender={(_id, _phase, duration) => {
          metrics.commits++;
          metrics.renderMs += duration;
        }}
      >
        <DataTable
          resource="invoice"
          endpoint={`/api/v1/table-fixture?scope=${scope}&per_page=${rowCount}`}
          columns={columns}
          withoutStoringPreferences
          withResourcefulActions
          linkToEdit="/invoices/:id/edit"
          showEdit={() => permissions}
          showArchive={() => false}
          showDelete={() => false}
          showRestore={() => false}
          dateRangeColumns={filterTests ? dateColumns : undefined}
          filterColumns={filterTests ? columnFilters : undefined}
          customActions={actionTests ? customActions : undefined}
        />
      </Profiler>
      {mirror && (
        <section data-testid="mirror">
          <Table resizable="mirror">
            <Thead>
              <Th resizable="/api/v1/table-fixture.field0">Mirror column</Th>
              <Th>Other</Th>
            </Thead>
            <Tbody>
              <Tr>
                <Td resizable="/api/v1/table-fixture.field0">Mirror value</Td>
                <Td>Other</Td>
              </Tr>
            </Tbody>
          </Table>
        </section>
      )}
    </>
  );
}
declare global {
  interface Window {
    tableFixture: {
      metrics: typeof metrics;
      reset: () => void;
      refresh: () => Promise<void>;
      ready: Promise<{
        responseToInteractiveMs: number;
        navigationToInteractiveMs: number;
        renderMs: number;
        formats: number;
        actions: number;
      }>;
    };
  }
}
window.tableFixture = {
  metrics,
  reset: () =>
    Object.keys(metrics).forEach((key) => {
      metrics[key as keyof typeof metrics] = 0;
    }),
  refresh: async () => {
    await queryClient.invalidateQueries();
  },
  ready: new Promise((resolve) => {
    const check = () => {
      const body = document.querySelector('tbody');
      if (
        body &&
        document.querySelectorAll('[data-cell]').length === rowCount &&
        getComputedStyle(body).pointerEvents === 'auto'
      ) {
        resolve({
          responseToInteractiveMs:
            performance.now() - requestTimings.resolvedAt,
          navigationToInteractiveMs: performance.now(),
          renderMs: metrics.renderMs,
          formats: metrics.formats,
          actions: metrics.actions,
        });
      } else requestAnimationFrame(check);
    };
    requestAnimationFrame(check);
  }),
};
void i18n
  .init({
    lng: 'en',
    resources: { en: { translation: {} } },
    initImmediate: false,
  })
  .then(() => {
    createRoot(document.getElementById('root')!).render(
      <Provider store={store}>
        <QueryClientProvider client={queryClient}>
          <I18nextProvider i18n={i18n}>
            <MemoryRouter>
              <Fixture />
            </MemoryRouter>
          </I18nextProvider>
        </QueryClientProvider>
      </Provider>
    );
  });
