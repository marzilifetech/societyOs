/**
 * Settings → Accessibility: the senior-mode switch (larger text and
 * buttons, stronger contrast) and how to use the phone's screen reader.
 *
 * What would make these fail: the setting not reaching the store that
 * DesignSystemRoot reads (so the app never re-scales); one setting offered
 * as four controls (a switch, two preview cards and two columns), which a
 * screen reader read out as four different things; a switch that does not
 * announce whether it is on.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useSegments: () => [],
}));

import AccessibilitySettingsScreen from '../app/settings/accessibility';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';
import { useAccessibilityStore } from '../src/store/accessibility.store';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderScreen() {
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <DesignSystemRoot fontsReady>
        <AccessibilitySettingsScreen />
      </DesignSystemRoot>
    </SafeAreaProvider>,
  );
}

const LARGER = 'Larger text and buttons';

beforeEach(() => {
  // Nothing is mounted yet, so no act() is needed.
  useAccessibilityStore.setState({ seniorMode: false });
});

it('one switch turns senior mode on and off, and says which it is', () => {
  renderScreen();
  const sw = () => screen.getByRole('switch', { name: LARGER });
  expect(sw().props.accessibilityState).toMatchObject({ checked: false });
  fireEvent.press(sw());
  expect(useAccessibilityStore.getState().seniorMode).toBe(true);
  expect(sw().props.accessibilityState).toMatchObject({ checked: true });
  fireEvent.press(sw());
  expect(useAccessibilityStore.getState().seniorMode).toBe(false);
});

it('the setting is one control, not four', () => {
  renderScreen();
  expect(screen.getAllByRole('switch')).toHaveLength(1);
  expect(screen.queryByRole('button', { name: /mode|larger fonts/i })).toBeNull();
});

it('explains the phone’s own screen reader by name', () => {
  renderScreen();
  // Jest runs as iOS.
  expect(screen.getByText('VoiceOver')).toBeTruthy();
});
