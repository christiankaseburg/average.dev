import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: import.meta.dirname,
  resolve: {
    alias: {
      '@average.dev/jolly-jammin-shared': path.resolve(
        import.meta.dirname,
        '../../libs/jolly-jammin-shared/src/index.ts'
      ),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.{test,spec}.ts'],
  },
});
