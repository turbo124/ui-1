import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    {
      name: 'cta-test-private-exports',
      enforce: 'pre',
      transform(source, id) {
        // Expose the existing implementations only in this test bundle. Keep
        // production files and all permission/navigation logic unchanged.
        const exports = [
          [
            '/src/pages/tasks/common/components/TaskSlider.tsx',
            'useGenerateActivityElement',
          ],
          [
            '/src/pages/dashboard/components/NeedsAttention.tsx',
            'NeedsAttentionRow',
          ],
        ] as const;
        for (const [path, name] of exports) {
          if (id.split('?')[0].endsWith(path)) {
            return source.replace(
              `function ${name}(`,
              `export function ${name}(`
            );
          }
        }
      },
    },
    react(),
  ],
  resolve: {
    tsconfigPaths: true,
    alias: [
      {
        find: /^\.\.\/hooks\/useSockets$/,
        replacement: fileURLToPath(
          new URL(
            './tests/browser/fixtures/cta-permissions/sockets.ts',
            import.meta.url
          )
        ),
      },
      {
        find: /^\$app$/,
        replacement: fileURLToPath(
          new URL(
            './tests/browser/fixtures/cta-permissions/emitter.ts',
            import.meta.url
          )
        ),
      },
      {
        find: /^\$app\/common\/hooks\/useSockets$/,
        replacement: fileURLToPath(
          new URL(
            './tests/browser/fixtures/cta-permissions/sockets.ts',
            import.meta.url
          )
        ),
      },
    ],
  },
});
