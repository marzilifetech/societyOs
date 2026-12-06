/**
 * The staff tab bar on the design system, in light and dark (night duty).
 *
 * What would make these fail: a tab colour that is not a palette role (it
 * used hard-coded greys and a near-black #030712 in dark mode); maroon used as
 * text on the dark bar, where it fails contrast (the ink role lifts to rose);
 * a badge count drawn below 12px (it was 10px).
 */
import { render } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palette, paletteDark } from '@marzi/tokens/native';
import { TokensProvider } from '@marzi/ui-native';

type TabBarStyle = { backgroundColor: string };
type Options = {
  tabBarIcon?: (p: { focused: boolean; color: string; size: number }) => ReactElement;
  tabBarLabel?: (p: { focused: boolean; color: string }) => ReactElement;
};
type TabsProps = {
  children: ReactNode;
  screenOptions: {
    tabBarActiveTintColor: string;
    tabBarInactiveTintColor: string;
    tabBarStyle: TabBarStyle;
  };
};
const mockTabs: TabsProps[] = [];
const mockScreens: { name: string; options: Options }[] = [];
let mockScheme: 'light' | 'dark' = 'light';

jest.mock('expo-router', () => {
  const Tabs = (props: TabsProps) => {
    mockTabs.push(props);
    return props.children;
  };
  Tabs.Screen = (props: { name: string; options: Options }) => {
    mockScreens.push(props);
    return null;
  };
  return { Tabs };
});
jest.mock('nativewind', () => ({ useColorScheme: () => ({ colorScheme: mockScheme }) }));
jest.mock('../src/lib/navigation', () => ({ appNavigator: { markReady: jest.fn() } }));
jest.mock('../src/store/settings.store', () => ({
  useSettingsStore: (sel: (s: { badges: { tasks: number } }) => unknown) =>
    sel({ badges: { tasks: 3 } }),
}));

import TabLayout from '../app/(tabs)/_layout';

beforeEach(() => {
  mockTabs.length = 0;
  mockScreens.length = 0;
});

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function layout(scheme: 'light' | 'dark') {
  mockScheme = scheme;
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <TokensProvider scheme={scheme}>
        <TabLayout />
      </TokensProvider>
    </SafeAreaProvider>,
  );
  return mockTabs[mockTabs.length - 1].screenOptions;
}

it.each([
  ['light', palette],
  ['dark', paletteDark],
] as const)('takes its %s colours from the palette roles', (scheme, p) => {
  const options = layout(scheme);
  expect(options.tabBarActiveTintColor).toBe(p['primary-ink']);
  expect(options.tabBarInactiveTintColor).toBe(p['muted-foreground']);
  expect(options.tabBarStyle.backgroundColor).toBe(p.card);
});

it('draws the task count at 12px or more', () => {
  layout('light');
  const tasks = mockScreens.find((s) => s.name === 'tasks')!;
  const icon = render(
    <TokensProvider>
      {tasks.options.tabBarIcon!({ focused: false, color: palette.foreground, size: 24 })}
    </TokensProvider>,
  );
  const count = icon.getByText('3');
  expect(StyleSheet.flatten(count.props.style).fontSize).toBeGreaterThanOrEqual(12);
});

it('labels each tab at 12px or more', () => {
  layout('light');
  const home = mockScreens.find((s) => s.name === 'index')!;
  const label = render(
    <TokensProvider>
      {home.options.tabBarLabel!({ focused: true, color: palette.foreground })}
    </TokensProvider>,
  );
  const text = label.UNSAFE_root.findAll(
    (n: { props: { children?: unknown } }) => typeof n.props.children === 'string',
  )[0];
  expect(StyleSheet.flatten(text.props.style).fontSize).toBeGreaterThanOrEqual(12);
});
