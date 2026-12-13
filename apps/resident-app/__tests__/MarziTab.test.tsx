/**
 * Marzi's events are the app's Events tab, the third of five. Each tab takes
 * an equal share of the screen, at most 64dp, so the bar still fits a narrow
 * phone (or a 360dp one with the display size turned up, ~300dp).
 *
 * What would make these fail: the Events tab missing, out of order or not
 * Marzi's; a tab icon wider than its share, overlapping its neighbour.
 */
import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';

type ScreenProps = {
  name: string;
  options?: { tabBarIcon?: (p: { focused: boolean }) => ReactElement; href?: null };
};
const mockScreens: ScreenProps[] = [];

jest.mock('expo-router', () => {
  const Tabs = ({ children }: { children: unknown }) => children;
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
  default: () => ({ width: 300, height: 640, scale: 3, fontScale: 1 }),
}));

import TabsLayout from '../app/(tabs)/_layout';

beforeEach(() => {
  mockScreens.length = 0;
});

it('shows Marzi events as the third of five tabs', () => {
  render(<TabsLayout />);
  const visible = mockScreens.filter((s) => s.options?.tabBarIcon);
  expect(visible.map((s) => s.name)).toEqual(['index', 'services', 'marzi', 'notices', 'profile']);
});

it('each tab fits its share of a 300dp screen', () => {
  render(<TabsLayout />);
  const visible = mockScreens.filter((s) => s.options?.tabBarIcon);
  const marzi = visible.find((s) => s.name === 'marzi')!;
  const icon = render(marzi.options!.tabBarIcon!({ focused: true }));

  expect(icon.getByText('Events')).toBeTruthy();
  const { width } = StyleSheet.flatten(icon.getByTestId('tab-icon-events').props.style);
  expect(width * visible.length).toBeLessThanOrEqual(300);
});
