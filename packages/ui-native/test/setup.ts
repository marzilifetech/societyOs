// `process` is undefined in this preset's sandbox; Expo modules read process.env.
if (typeof (globalThis as { process?: unknown }).process === 'undefined') {
  (globalThis as { process?: unknown }).process = { env: {} };
}

jest.mock(
  'react-native-safe-area-context',

  () => require('react-native-safe-area-context/jest/mock').default,
);
