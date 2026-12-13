import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

// Unit tests for admin-web's pure helpers (src/lib). Pages are checked by
// typecheck and Playwright; the mapping from API shapes to what a table shows
// lives in helpers so it can be pinned here against real response shapes.
// A Server Component with no hooks can also be rendered here, to static HTML
// with react-dom/server (src/app/staff-app/__tests__).
export default defineConfig({
  resolve: {
    // The app's `@/` alias (tsconfig paths), so tests import as the app does.
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  // tsconfig says jsx: preserve (Next compiles JSX itself); tests compile it.
  oxc: { jsx: { runtime: 'automatic' } },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
