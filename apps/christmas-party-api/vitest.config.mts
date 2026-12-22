import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: import.meta.dirname,
  resolve: {
    alias: {
      '@average.dev/christmas-party-shared': path.resolve(
        import.meta.dirname,
        '../../libs/christmas-party-shared/src/index.ts'
      ),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.{test,spec}.ts'],
  },
});
