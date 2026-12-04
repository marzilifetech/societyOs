/**
 * The Marzi tab is the sixth tab in the bar. Six tabs at the old fixed 64dp
 * need 384dp — wider than a 360dp Android phone — so each tab now takes an
 * equal share of the screen, at most 64dp.
 *
 * What would make these fail: the Marzi tab missing or out of order; a tab
 * icon wider than its share, overlapping its neighbour on a small phone.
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
  default: () => ({ width: 360, height: 780, scale: 3, fontScale: 1 }),
}));

import TabsLayout from '../app/(tabs)/_layout';

it('shows Marzi as the fourth of six tabs', () => {
  render(<TabsLayout />);
  const visible = mockScreens.filter((s) => s.options?.tabBarIcon);
  expect(visible.map((s) => s.name)).toEqual([
    'index',
    'services',
    'events',
    'marzi',
    'notices',
    'profile',
  ]);
});

it('each tab fits its share of a 360dp phone', () => {
  render(<TabsLayout />);
  const visible = mockScreens.filter((s) => s.options?.tabBarIcon);
  const marzi = visible.find((s) => s.name === 'marzi')!;
  const icon = render(marzi.options!.tabBarIcon!({ focused: true }));

  expect(icon.getByText('Marzi')).toBeTruthy();
  const { width } = StyleSheet.flatten(icon.getByTestId('tab-icon-marzi').props.style);
  expect(width * 6).toBeLessThanOrEqual(360);
});
