import { readFileSync } from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Isolate the production table/query/resize components from account services.
// TABLE_PERFORMANCE_SOURCE can point at an unmodified checkout for comparisons.
const fixture = path.resolve('tests/browser/fixtures/data-table');
const serviceModules = new Set([
  'src/index',
  'src/common/colors',
  'src/common/helpers',
  'src/common/helpers/request',
  'src/common/helpers/company-session',
  'src/common/helpers/toast/toast',
  'src/common/hooks/useReactSettings',
  'src/common/hooks/useCurrentCompany',
  'src/common/hooks/useCurrentCompanyUser',
  'src/common/hooks/useCurrentUser',
  'src/common/hooks/useAccentColor',
  'src/common/hooks/useAdjustColorDarkness',
  'src/common/hooks/useRefetch',
  'src/common/hooks/usePreventNavigation',
  'src/common/hooks/useAddPreventNavigationEvents',
]);
const controlModules = new Set([
  'src/components/forms/index',
  'src/components/guards/Guard',
  'src/common/guards/Guard',
  'src/components/datatables/Actions',
  'src/components/datatables/DateRangePicker',
  'src/components/FilterColumn',
  'src/components/tables/Pagination',
]);

export default defineConfig({
  plugins: [
    {
      name: 'table-fixture-services',
      enforce: 'pre',
      resolveId(source, importer) {
        const resolved =
          source === '$app'
            ? path.resolve('src/index')
            : source.startsWith('$app/')
              ? path.resolve('src', source.slice(5))
              : source.startsWith('.') && importer
                ? path.resolve(path.dirname(importer), source)
                : '';
        const relative = path
          .relative(process.cwd(), resolved)
          .replace(/\.(tsx?|jsx?)$/, '');
        if (serviceModules.has(relative)) return `${fixture}/services.ts`;
        if (
          controlModules.has(relative) ||
          relative === 'src/components/forms'
        ) {
          return `${fixture}/controls.tsx`;
        }
      },
      load(id) {
        const original = process.env.TABLE_PERFORMANCE_SOURCE;
        const relative = path.relative(process.cwd(), id);
        if (
          original &&
          [
            'src/components/DataTable.tsx',
            'src/components/dropdown/Dropdown.tsx',
            'src/components/tables/Td.tsx',
            'src/components/tables/Th.tsx',
            'src/components/tables/Tr.tsx',
            'src/common/hooks/useResizeColumn.ts',
          ].includes(relative)
        ) {
          return readFileSync(path.join(original, relative), 'utf8');
        }
      },
    },
    react(),
  ],
  resolve: {
    tsconfigPaths: true,
    alias: { 'react-dom/client': 'react-dom/profiling' },
  },
  build: {
    // Baseline and optimized runs can use different ports. Keep their builds
    // separate too, so one preview server never serves another run's code.
    outDir: `dist-table-performance/${process.env.TABLE_PERFORMANCE_PORT || 4176}`,
    rolldownOptions: { input: `${fixture}/index.html` },
  },
});
