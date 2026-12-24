/// <reference types='vitest' />
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(() => ({
  root: import.meta.dirname,
  base: process.env.VITE_APP_VERSION ? `/${process.env.VITE_APP_VERSION}/` : '/',
  cacheDir: '../../node_modules/.vite/apps/jolly-jammin-web',
  server: {
    port: 4202,
    host: true,
  },
  preview: {
    port: 4202,
    host: true,
  },
  resolve: {
    tsconfigPaths: true,
    alias: {
      '@average.dev/jolly-jammin-shared': path.resolve(
        import.meta.dirname,
        '../../libs/jolly-jammin-shared/src/index.ts'
      ),
    },
  },
  plugins: [react()],
  build: {
    outDir: '../../dist/apps/jolly-jammin-web',
    emptyOutDir: true,
    reportCompressedSize: true,
    commonjsOptions: {
      transformMixedEsModules: true,
    },
  },
  test: {
    name: 'jolly-jammin-web',
    watch: false,
    globals: true,
    environment: 'jsdom',
    include: ['{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    reporters: ['default'],
    coverage: {
      reportsDirectory: '../../coverage/apps/jolly-jammin-web',
      provider: 'v8' as const,
    },
  },
}));
