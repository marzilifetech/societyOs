/**
 * The design system for the whole app, mounted once in app/_layout.tsx.
 *
 * What would make these fail: senior mode no longer reaching the design
 * system's components (they would stay at the default size for the residents
 * who turned it on), or the brand face switched on before its files have
 * loaded (iOS and Android then draw the system font with a warning — or a
 * missing-glyph box on some Android builds).
 */
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { Text } from '@marzi/ui-native';

import { DesignSystemRoot } from '../src/components/DesignSystemRoot';
import { useAccessibilityStore } from '../src/store/accessibility.store';

const styleOf = () => StyleSheet.flatten(screen.getByText('Hello').props.style);

beforeEach(() => useAccessibilityStore.setState({ seniorMode: false }));

it('carries senior mode to every design-system component', () => {
  const { unmount } = render(
    <DesignSystemRoot fontsReady>
      <Text variant="body">Hello</Text>
    </DesignSystemRoot>,
  );
  const regular = styleOf().fontSize as number;
  unmount();

  useAccessibilityStore.setState({ seniorMode: true });
  render(
    <DesignSystemRoot fontsReady>
      <Text variant="body">Hello</Text>
    </DesignSystemRoot>,
  );
  expect(styleOf().fontSize).toBeGreaterThan(regular);
});

it('uses the brand face only once the fonts have loaded', () => {
  const { unmount } = render(
    <DesignSystemRoot fontsReady={false}>
      <Text variant="body">Hello</Text>
    </DesignSystemRoot>,
  );
  expect(styleOf().fontFamily).toBeUndefined();
  unmount();

  render(
    <DesignSystemRoot fontsReady>
      <Text variant="body">Hello</Text>
    </DesignSystemRoot>,
  );
  expect(styleOf().fontFamily).toBe('BricolageGrotesque_400Regular');
});
