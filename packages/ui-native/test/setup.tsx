// `process` is undefined in this preset's sandbox; Expo modules read process.env.
if (typeof (globalThis as { process?: unknown }).process === 'undefined') {
  (globalThis as { process?: unknown }).process = { env: {} };
}

jest.mock(
  'react-native-safe-area-context',

  () => require('react-native-safe-area-context/jest/mock').default,
);

// Icon fonts load asynchronously and update state after the test has finished.
// A plain element keeps the glyph name inspectable.
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  function Icon({ name, ...rest }: { name: string }) {
    return <Text {...rest}>{name}</Text>;
  }
  return { Ionicons: Icon };
});
