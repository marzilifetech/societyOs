module.exports = {
  preset: 'jest-expo',
  // The first render in a file pays jest-expo's cold transform of React
  // Native. Alone that is well under 5 s; under `pnpm test`, with every
  // package's suite running at once, it reached 20 s and two tests timed out
  // without anything being wrong. A test that genuinely hangs still fails.
  testTimeout: 20_000,
  setupFiles: ['<rootDir>/test/setup.tsx'],
  testMatch: ['<rootDir>/src/**/*.test.tsx', '<rootDir>/src/**/*.test.ts'],
  transformIgnorePatterns: [
    'node_modules/(?!((.pnpm/[^/]*/node_modules/))?((jest-)?react-native|@react-native(-community)?|@react-native/.*|expo(nent)?|@expo(nent)?/.*|@marzi/.*))',
  ],
};
