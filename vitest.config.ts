import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  resolve: {
    alias: {
      '@tripsphere/shared': path.resolve(__dirname, 'packages/shared/src/index.ts'),
    },
  },
  test: {
    globals: true,
    environment: 'node',
    testTimeout: 15000,
    include: [
      'apps/api/src/__tests__/**/*.test.ts',
      'tests/integration/**/*.test.ts',
      'tests/concurrency/**/*.test.ts',
    ],
  },
});
