module.exports = {
  preset: 'jest-expo',
  setupFiles: ['<rootDir>/test/setup.tsx'],
  testMatch: ['<rootDir>/src/**/*.test.tsx', '<rootDir>/src/**/*.test.ts'],
  transformIgnorePatterns: [
    'node_modules/(?!((.pnpm/[^/]*/node_modules/))?((jest-)?react-native|@react-native(-community)?|@react-native/.*|expo(nent)?|@expo(nent)?/.*|@marzi/.*))',
  ],
};
