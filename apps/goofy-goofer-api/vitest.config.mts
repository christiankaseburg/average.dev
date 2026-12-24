import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: import.meta.dirname,
  resolve: {
    alias: {
      '@average.dev/goofy-goofer-shared': path.resolve(
        import.meta.dirname,
        '../../libs/goofy-goofer-shared/src/index.ts'
      ),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.{test,spec}.ts'],
  },
});
