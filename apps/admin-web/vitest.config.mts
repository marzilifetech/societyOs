import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

// Unit tests for admin-web's pure helpers (src/lib). Pages are checked by
// typecheck and Playwright; the mapping from API shapes to what a table shows
// lives in helpers so it can be pinned here against real response shapes.
export default defineConfig({
  resolve: {
    // The app's `@/` alias (tsconfig paths), so tests import as the app does.
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
