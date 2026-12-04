/**
 * Sign-in screens with the keyboard open. On edge-to-edge Android the keyboard
 * is drawn over the screen, which hid the OTP boxes and the Verify button.
 */

import { render, screen } from '@testing-library/react-native';
import React from 'react';
import { Platform, ScrollView, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

let mockKeyboardHeight = 0;
jest.mock('../src/hooks/useKeyboardHeight', () => ({
  useKeyboardHeight: () => mockKeyboardHeight,
}));

import { AuthScreen } from '../src/components/auth/AuthScreen';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function renderScreen() {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <AuthScreen
        hero={{
          icon: 'chatbubble-ellipses',
          title: 'Verify your number',
          subtitle: 'Enter the 4-digit code we sent',
        }}
      >
        <Text>Verify</Text>
      </AuthScreen>
    </SafeAreaProvider>,
  );
}

function bottomPadding(): number {
  const scroll = screen.UNSAFE_getByType(ScrollView);
  const style = Object.assign({}, ...[scroll.props.contentContainerStyle].flat(2).filter(Boolean));
  return style.paddingBottom;
}

describe('AuthScreen with the keyboard', () => {
  const originalOS = Platform.OS;
  afterEach(() => {
    Platform.OS = originalOS;
    mockKeyboardHeight = 0;
  });

  it('keeps the instruction and drops the subtitle while the keyboard is open', () => {
    mockKeyboardHeight = 320;
    renderScreen();
    expect(screen.getByText('Verify your number')).toBeTruthy();
    expect(screen.queryByText('Enter the 4-digit code we sent')).toBeNull();
  });

  it('shows the full hero when the keyboard is closed', () => {
    renderScreen();
    expect(screen.getByText('Enter the 4-digit code we sent')).toBeTruthy();
  });

  it('on Android, leaves room under the form for the keyboard so the form scrolls above it', () => {
    Platform.OS = 'android';
    renderScreen();
    const closed = bottomPadding();

    mockKeyboardHeight = 320;
    screen.unmount();
    renderScreen();
    expect(bottomPadding()).toBeGreaterThanOrEqual(320);
    expect(bottomPadding()).toBeGreaterThan(closed);
  });
});
