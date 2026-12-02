module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/*.test.ts'],
  // generated/ is emitted, and emit.ts writes files — neither belongs in a
  // coverage or test sweep.
  testPathIgnorePatterns: ['/node_modules/', '/generated/'],
};
