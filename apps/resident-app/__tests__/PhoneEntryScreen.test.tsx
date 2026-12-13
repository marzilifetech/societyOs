/**
 * The phone-number step never asks for a fingerprint or the phone's PIN.
 *
 * It used to: a resident who once tapped "Enable biometric login" got a
 * fingerprint / device-PIN prompt every time this screen opened. Residents
 * asked for it to go, so sign-in is the phone number and the SMS code only.
 * Phones that still carry the old `biometricEnabled` flag must get the same
 * plain screen.
 */

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const mockAuthenticate = jest.fn().mockResolvedValue({ success: true });
jest.mock(
  'expo-local-authentication',
  () => ({
    authenticateAsync: (...a: unknown[]) => mockAuthenticate(...a),
    hasHardwareAsync: jest.fn().mockResolvedValue(true),
    isEnrolledAsync: jest.fn().mockResolvedValue(true),
  }),
  { virtual: true },
);

// The old prompt was Android-only; make sure the test is not passing merely
// because jest-expo runs as iOS.
jest.mock('../src/lib/features', () => ({
  ...jest.requireActual('../src/lib/features'),
  BIOMETRIC_LOGIN_ENABLED: true,
}));

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  router: { replace: (...a: unknown[]) => mockReplace(...a), back: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => ({ societyId: 's1', societyName: 'Brigade Parkside' }),
}));

jest.mock('../src/hooks/useSmsOtpAutoRead', () => ({
  useSmsOtpAutoRead: jest.fn(),
  requestPhoneNumberHint: jest.fn().mockResolvedValue(null),
}));

const mockRestore = jest.fn().mockResolvedValue(true);
jest.mock('../src/store/auth.store', () => ({
  useAuthStore: Object.assign((sel: (s: unknown) => unknown) => sel({}), {
    getState: () => ({ restoreSession: mockRestore }),
  }),
}));

import PhoneEntryScreen from '../src/components/auth/PhoneEntryScreen';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

describe('Phone entry — no biometric or device-PIN prompt', () => {
  beforeEach(() => {
    mockAuthenticate.mockClear();
    mockReplace.mockClear();
    mockRestore.mockClear();
    // A phone that opted in under the old app: flag set, session stored.
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) => {
      if (key === 'biometricEnabled') return 'true';
      if (key === 'auth_token') return 'stored-token';
      return null;
    });
  });

  afterEach(() => {
    (SecureStore.getItemAsync as jest.Mock).mockReset().mockResolvedValue(null);
  });

  it('an old biometricEnabled flag with a saved token shows nothing extra and does not block sign-in', async () => {
    render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <PhoneEntryScreen />
      </SafeAreaProvider>,
    );
    // Let the screen's on-open effect read SecureStore and act on it.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(mockAuthenticate).not.toHaveBeenCalled();
    expect(mockRestore).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();

    const input = screen.getByTestId('phone-input');
    await act(async () => {
      fireEvent.changeText(input, '9876543210');
    });
    expect(screen.getByTestId('phone-input').props.value).toContain('98765');
  });
});
