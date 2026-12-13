/**
 * The OTP step: what a resident sees and can do after a wrong, expired or
 * locked-out code. A wrong code used to read "Unauthorized Exception" and
 * leave the keyboard closed.
 *
 * And after a right one: straight into the app. It used to stop and offer
 * "Enable biometric login", which then put a fingerprint / phone-PIN prompt
 * in front of every sign-in; residents asked for it to go.
 */

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import React from 'react';
import { Alert, Keyboard, TextInput } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { tones } from '@marzi/tokens/native';

const mockPost = jest.fn();
const mockGet = jest.fn();
jest.mock('../src/lib/api', () => {
  const actual = jest.requireActual('../src/lib/api');
  return {
    ...actual,
    api: {
      post: (...a: unknown[]) => mockPost(...a),
      get: (...a: unknown[]) => mockGet(...a),
    },
  };
});

// A phone with a fingerprint enrolled, on the platform the offer used to
// appear on — so "no offer" means the offer is gone, not that it was skipped.
jest.mock(
  'expo-local-authentication',
  () => ({
    hasHardwareAsync: jest.fn().mockResolvedValue(true),
    isEnrolledAsync: jest.fn().mockResolvedValue(true),
    authenticateAsync: jest.fn().mockResolvedValue({ success: true }),
  }),
  { virtual: true },
);
jest.mock('../src/lib/features', () => ({
  ...jest.requireActual('../src/lib/features'),
  BIOMETRIC_LOGIN_ENABLED: true,
}));

jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), back: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => ({
    phone: '+919876543210',
    societyId: 's1',
    societyName: 'Brigade Parkside',
  }),
}));

jest.mock('../src/hooks/useSmsOtpAutoRead', () => ({
  useSmsOtpAutoRead: jest.fn(),
  requestPhoneNumberHint: jest.fn().mockResolvedValue(null),
}));

jest.mock('../src/store/auth.store', () => ({
  useAuthStore: Object.assign((sel: (s: unknown) => unknown) => sel({ setAuth: jest.fn() }), {
    getState: () => ({ restoreSession: jest.fn() }),
  }),
}));

import OtpVerifyScreen from '../src/components/auth/OtpVerifyScreen';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

/** What @societyos/api-client throws for a 4xx. */
function serverError(status: number, code: string, message = 'Unauthorized Exception') {
  return Object.assign(new Error(message), { status, code, body: { error: { code, message } } });
}

function renderScreen() {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <OtpVerifyScreen />
    </SafeAreaProvider>,
  );
}

async function typeCode(code: string) {
  await act(async () => {
    fireEvent.changeText(screen.getByTestId('otp-input'), code);
  });
}

describe('OTP verify — a code that does not work', () => {
  let focus: jest.SpyInstance;

  beforeEach(() => {
    mockPost.mockReset();
    focus = jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => undefined);
    jest.spyOn(Keyboard, 'isVisible').mockReturnValue(false);
    jest.spyOn(global, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 0;
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('says what to do instead of the server text, clears the boxes and reopens the keyboard', async () => {
    mockPost.mockRejectedValueOnce(serverError(401, 'INVALID_OTP'));
    renderScreen();
    focus.mockClear();

    await typeCode('1234');

    const message = screen.getByTestId('otp-error');
    expect(screen.queryByText(/Unauthorized Exception/)).toBeNull();
    expect(screen.getByText(/That code is not right/)).toBeTruthy();
    expect(message).toBeTruthy();
    expect(screen.getByTestId('otp-input').props.value).toBe('');
    // Still typeable: a read-only field is what closed the keyboard before.
    expect(screen.getByTestId('otp-input').props.editable).toBe(true);
    expect(focus).toHaveBeenCalled();
  });

  it('rings the first box in red once the field has focus again', async () => {
    mockPost.mockRejectedValueOnce(serverError(401, 'INVALID_OTP'));
    renderScreen();
    await typeCode('1234');
    await act(async () => {
      fireEvent(screen.getByTestId('otp-input'), 'focus');
    });

    const first = screen.getByTestId('otp-box-0', { includeHiddenElements: true });
    const style = Object.assign({}, ...[first.props.style].flat(2).filter(Boolean));
    expect(style.borderColor).toBe(tones.danger.ink);
    expect(style.borderWidth).toBe(3);
  });

  it('clears the message as soon as the resident types again', async () => {
    mockPost.mockRejectedValueOnce(serverError(401, 'INVALID_OTP'));
    renderScreen();
    await typeCode('1234');
    await typeCode('5');
    expect(screen.queryByTestId('otp-error')).toBeNull();
  });

  it('offers a new code straight away when the code has expired', async () => {
    mockPost.mockRejectedValueOnce(serverError(410, 'OTP_EXPIRED', 'OTP expired or not issued'));
    renderScreen();
    await typeCode('1234');
    expect(screen.getByText(/has expired/)).toBeTruthy();
    expect(screen.getByTestId('resend-code')).toBeTruthy();
  });

  it('stops typing and counts down after too many wrong codes', async () => {
    mockPost.mockRejectedValueOnce(serverError(403, 'OTP_LOCKED', 'Too many failed attempts'));
    renderScreen();
    await typeCode('1234');
    expect(screen.getByText(/Too many wrong codes/)).toBeTruthy();
    expect(screen.getByTestId('otp-input').props.editable).toBe(false);
    expect(screen.getByText(/You can ask for a new code in/)).toBeTruthy();
  });

  it('blames the connection, not the code, when the phone is offline', async () => {
    mockPost.mockRejectedValueOnce(new Error('Network request failed'));
    renderScreen();
    await typeCode('1234');
    expect(screen.getByText(/You seem to be offline/)).toBeTruthy();
    const first = screen.getByTestId('otp-box-0', { includeHiddenElements: true });
    const style = Object.assign({}, ...[first.props.style].flat(2).filter(Boolean));
    expect(style.borderColor).not.toBe(tones.danger.ink);
  });
});

describe('OTP verify — a code that works', () => {
  let alert: jest.SpyInstance;

  beforeEach(() => {
    mockPost.mockReset();
    mockGet.mockReset().mockResolvedValue({ id: 'r1' });
    (router.replace as jest.Mock).mockClear();
    (SecureStore.setItemAsync as jest.Mock).mockClear();
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('a correct code goes straight into the app, with no biometric offer', async () => {
    mockPost.mockResolvedValueOnce({
      accessToken: 'access',
      refreshToken: 'refresh',
      user: { id: 'u1', status: 'ACTIVE' },
    });
    renderScreen();
    await typeCode('1234');

    expect(router.replace).toHaveBeenCalledWith('/(tabs)');
    const titles = alert.mock.calls.map((c) => String(c[0]));
    expect(titles.filter((t) => /biometric|fingerprint|face id/i.test(t))).toEqual([]);
  });

  it('never writes the biometricEnabled flag', async () => {
    mockPost.mockResolvedValueOnce({
      accessToken: 'access',
      user: { id: 'u1', status: 'ACTIVE' },
    });
    renderScreen();
    await typeCode('1234');

    // Even if an old build's prompt were still wired, "Enable" must not exist.
    for (const call of alert.mock.calls) {
      const buttons = (call[2] ?? []) as { text?: string; onPress?: () => void }[];
      buttons.find((b) => b.text === 'Enable')?.onPress?.();
    }
    const keys = (SecureStore.setItemAsync as jest.Mock).mock.calls.map((c) => c[0]);
    expect(keys).not.toContain('biometricEnabled');
  });
});
