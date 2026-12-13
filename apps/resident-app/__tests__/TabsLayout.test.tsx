/**
 * The resident tab bar on the design system.
 *
 * What would make these fail: a tab colour that is not a palette role (the
 * bar read the old compat keys); a label drawn below 12px, or allowed to
 * shrink below it to fit; the bar and its icons staying the same size when
 * senior mode is on; the society Events tab coming back, or the Events tab
 * opening anything but Marzi's own events.
 */
import { Ionicons } from '@expo/vector-icons';
import { render } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { palette } from '@marzi/tokens/native';
import { TokensProvider } from '@marzi/ui-native';

type ScreenProps = {
  name: string;
  options?: {
    tabBarIcon?: (p: { focused: boolean }) => ReactElement;
    tabBarAccessibilityLabel?: string;
    href?: null;
  };
};
type TabsProps = {
  children: ReactNode;
  screenOptions: {
    tabBarStyle: { height: number; backgroundColor: string; borderTopColor: string };
  };
};
const mockScreens: ScreenProps[] = [];
const mockTabs: TabsProps[] = [];

jest.mock('expo-router', () => {
  const Tabs = (props: TabsProps) => {
    mockTabs.push(props);
    return props.children;
  };
  Tabs.Screen = (props: ScreenProps) => {
    mockScreens.push(props);
    return null;
  };
  return { Tabs, router: { replace: jest.fn() } };
});
jest.mock('../src/components/PendingVisitorsPill', () => ({ PendingVisitorsPill: () => null }));
jest.mock('../src/lib/api', () => ({ api: { get: jest.fn() } }));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 360, height: 780, scale: 3, fontScale: 1 }),
}));

import TabsLayout from '../app/(tabs)/_layout';

beforeEach(() => {
  mockScreens.length = 0;
  mockTabs.length = 0;
});

function layout(scale: 'default' | 'senior' = 'default') {
  render(
    <TokensProvider scale={scale}>
      <TabsLayout />
    </TokensProvider>,
  );
  const tabs = mockTabs[mockTabs.length - 1];
  const icon = (name: string, focused: boolean) => {
    const screen = mockScreens.find((s) => s.name === name)!;
    return render(
      <TokensProvider scale={scale}>{screen.options!.tabBarIcon!({ focused })}</TokensProvider>,
    );
  };
  return { bar: tabs.screenOptions.tabBarStyle, icon };
}

it('paints the bar from palette roles', () => {
  const { bar } = layout();
  expect(bar.backgroundColor).toBe(palette.card);
  expect(bar.borderTopColor).toBe(palette.border);
});

it('marks the current tab in maroon and the others in the muted ink', () => {
  const { icon } = layout();
  const on = icon('marzi', true);
  expect(on.UNSAFE_getByType(Ionicons).props.color).toBe(palette.primary);
  expect(StyleSheet.flatten(on.getByText('Events').props.style).color).toBe(palette.primary);

  const off = icon('marzi', false);
  expect(off.UNSAFE_getByType(Ionicons).props.color).toBe(palette['muted-foreground']);
  expect(StyleSheet.flatten(off.getByText('Events').props.style).color).toBe(
    palette['muted-foreground'],
  );
});

it('never draws a label below 12px, even shrunk to fit', () => {
  const { icon } = layout();
  const label = icon('services', false).getByText('Services');
  const { fontSize } = StyleSheet.flatten(label.props.style);
  expect(fontSize).toBeGreaterThanOrEqual(12);
  if (label.props.adjustsFontSizeToFit) {
    expect(fontSize * label.props.minimumFontScale).toBeGreaterThanOrEqual(12);
  }
});

it('grows the bar and its icons in senior mode', () => {
  const normal = layout('default');
  const normalIcon = normal.icon('index', false).UNSAFE_getByType(Ionicons).props.size;
  const senior = layout('senior');
  const seniorIcon = senior.icon('index', false).UNSAFE_getByType(Ionicons).props.size;

  expect(senior.bar.height).toBeGreaterThan(normal.bar.height);
  expect(seniorIcon).toBeGreaterThan(normalIcon);
});

describe('events are Marzi events', () => {
  /** The tabs a resident can reach, in bar order, by their label. */
  function visibleTabs() {
    layout();
    return mockScreens
      .filter((s) => s.options?.href !== null)
      .map((s) => {
        const drawn = render(
          <TokensProvider scale="default">
            {s.options!.tabBarIcon!({ focused: false })}
          </TokensProvider>,
        );
        return { name: s.name, label: String(drawn.getByText(/./).props.children) };
      });
  }

  it('shows five tabs: Home, Services, Events, Notices, Profile', () => {
    expect(visibleTabs().map((t) => t.label)).toEqual([
      'Home',
      'Services',
      'Events',
      'Notices',
      'Profile',
    ]);
  });

  it('the Events tab is the Marzi events route', () => {
    const events = visibleTabs().find((t) => t.label === 'Events')!;
    expect(events.name).toBe('marzi');
    const screen = mockScreens.find((s) => s.name === 'marzi')!;
    expect(screen.options!.tabBarAccessibilityLabel).toBe('Marzi events');
    const drawn = render(
      <TokensProvider scale="default">
        {screen.options!.tabBarIcon!({ focused: true })}
      </TokensProvider>,
    );
    expect(drawn.UNSAFE_getByType(Ionicons).props.name).toBe('calendar');
  });

  it('there is no society events tab', () => {
    layout();
    const society = mockScreens.filter((s) => s.name === 'events');
    // The old route stays registered only so old links redirect; it is never a tab.
    expect(society.every((s) => s.options?.href === null)).toBe(true);
    expect(visibleTabs().map((t) => t.name)).not.toContain('events');
  });

  it('fits each of the five tabs into a 360dp phone at the full 64dp', () => {
    layout();
    const tab = render(
      <TokensProvider scale="default">
        {mockScreens.find((s) => s.name === 'index')!.options!.tabBarIcon!({ focused: false })}
      </TokensProvider>,
    );
    expect(StyleSheet.flatten(tab.getByTestId('tab-icon-home').props.style).width).toBe(64);
  });
});
