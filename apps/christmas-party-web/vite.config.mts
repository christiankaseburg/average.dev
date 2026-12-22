/// <reference types='vitest' />
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(() => ({
  root: import.meta.dirname,
  base: process.env.VITE_APP_VERSION ? `/${process.env.VITE_APP_VERSION}/` : '/',
  cacheDir: '../../node_modules/.vite/apps/christmas-party-web',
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
      '@average.dev/christmas-party-shared': path.resolve(
        import.meta.dirname,
        '../../libs/christmas-party-shared/src/index.ts'
      ),
    },
  },
  plugins: [react()],
  build: {
    outDir: '../../dist/apps/christmas-party-web',
    emptyOutDir: true,
    reportCompressedSize: true,
    commonjsOptions: {
      transformMixedEsModules: true,
    },
  },
  test: {
    name: 'christmas-party-web',
    watch: false,
    globals: true,
    environment: 'jsdom',
    include: ['{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    reporters: ['default'],
    coverage: {
      reportsDirectory: '../../coverage/apps/christmas-party-web',
      provider: 'v8' as const,
    },
  },
}));
