/// <reference types='vitest' />
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(() => ({
  root: import.meta.dirname,
  cacheDir: '../../node_modules/.vite/apps/palisade-web',
  server: {
    port: 4203,
    host: true,
  },
  preview: {
    port: 4203,
    host: true,
  },
  resolve: {
    tsconfigPaths: true,
    alias: {
      '@average.dev/palisade-shared': path.resolve(
        import.meta.dirname,
        '../../libs/palisade-shared/src/index.ts'
      ),
    },
  },
  plugins: [react()],
  build: {
    outDir: '../../dist/apps/palisade-web',
    emptyOutDir: true,
    reportCompressedSize: true,
    commonjsOptions: {
      transformMixedEsModules: true,
    },
  },
  test: {
    name: 'palisade-web',
    watch: false,
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    include: ['{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    reporters: ['default'],
    coverage: {
      reportsDirectory: '../../coverage/apps/palisade-web',
      provider: 'v8' as const,
    },
  },
}));
