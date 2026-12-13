/**
 * Staff sign-in: society → number → code → PIN, on the design system.
 *
 * What would make these fail: the number sent without +91, or with the
 * display space in it; Indian numerals (९८७६…) not read as digits; a refused
 * number answered with a modal instead of words under the field; a new
 * session skipping PIN setup; a second PIN that differs being saved; the
 * society search missing a society typed as "name city", or a failed load
 * leaving no way forward; and the sign-in card keeping a light-only colour in
 * dark mode (night duty), which is what the old palette classes did.
 */
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, TextInput } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';

const mockParams: Record<string, string | undefined> = {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn().mockResolvedValue(undefined),
  notificationAsync: jest.fn().mockResolvedValue(undefined),
  NotificationFeedbackType: { Success: 'success', Error: 'error' },
}));

const mockOtpError = { kind: 'wrong_code', message: 'That code is not right.' };
jest.mock('../src/lib/api', () => ({
  api: { post: jest.fn() },
  otpErrorMessage: jest.fn(() => mockOtpError),
}));

jest.mock('../src/lib/unwrapped-get', () => ({ getUnwrappedArray: jest.fn() }));

jest.mock('../src/lib/pin', () => ({
  PIN_LENGTH: 4,
  WEAK_PINS: new Set(['1234']),
  setPin: jest.fn().mockResolvedValue(undefined),
}));

const mockSetAuth = jest.fn().mockResolvedValue(undefined);
jest.mock('../src/store/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) => select({ setAuth: mockSetAuth }),
}));

const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
}));

import OtpVerifyScreen from '../app/(auth)/otp-verify';
import PhoneEntryScreen from '../app/(auth)/phone-entry';
import PinSetupScreen from '../app/(auth)/pin-setup';
import SocietySelectScreen from '../app/(auth)/society-select';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';
import { api } from '../src/lib/api';
import { setPin } from '../src/lib/pin';
import { getUnwrappedArray } from '../src/lib/unwrapped-get';
import { useLockStore } from '../src/store/lock.store';

const post = api.post as jest.Mock;
const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderAuth(ui: ReactNode) {
  // gcTime Infinity: a finite one leaves a 5-minute timer that keeps jest alive.
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>{ui}</DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const sheetColour = () =>
  StyleSheet.flatten(screen.getByTestId('auth-sheet').props.style).backgroundColor;

beforeEach(() => {
  jest.clearAllMocks();
  for (const key of Object.keys(mockParams)) delete mockParams[key];
  mockScheme.colorScheme = 'light';
  mockOtpError.kind = 'wrong_code';
  mockOtpError.message = 'That code is not right.';
});

describe('Find your society', () => {
  const societies = [
    { id: 's1', name: 'Marzi Senior Living', city: 'Pune' },
    { id: 's2', name: 'Green Acres', city: 'Bengaluru' },
    { id: 's3', name: 'Lakeview Towers', city: null },
  ];

  it('finds a society by name and city typed together', async () => {
    (getUnwrappedArray as jest.Mock).mockResolvedValue(societies);
    renderAuth(<SocietySelectScreen />);
    expect(await screen.findByText('Green Acres')).toBeTruthy();

    fireEvent.changeText(screen.getByLabelText('Search'), 'marzi pune');
    expect(screen.getByText('Marzi Senior Living')).toBeTruthy();
    expect(screen.queryByText('Green Acres')).toBeNull();
    expect(screen.queryByText('Lakeview Towers')).toBeNull();
  });

  it('takes the chosen society to the number step', async () => {
    (getUnwrappedArray as jest.Mock).mockResolvedValue(societies);
    renderAuth(<SocietySelectScreen />);
    fireEvent.press(await screen.findByRole('button', { name: /Lakeview Towers/ }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/(auth)/phone-entry',
      params: { societyId: 's3', societyName: 'Lakeview Towers' },
    });
  });

  it('says when nothing matches', async () => {
    (getUnwrappedArray as jest.Mock).mockResolvedValue(societies);
    renderAuth(<SocietySelectScreen />);
    await screen.findByText('Green Acres');
    fireEvent.changeText(screen.getByLabelText('Search'), 'zzz');
    expect(screen.getByText('No matches')).toBeTruthy();
  });

  it('offers Try again when the list fails to load', async () => {
    (getUnwrappedArray as jest.Mock)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(societies);
    renderAuth(<SocietySelectScreen />);
    fireEvent.press(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Green Acres')).toBeTruthy();
  });

  // The phone's reachability check said "no internet" (a stale DNS did it on
  // an emulator), react-query paused the request, and the first screen of the
  // app said "No societies yet — ask your society admin": wrong, and a dead end.
  describe('when the phone reports no internet', () => {
    afterEach(() => onlineManager.setOnline(true));

    it('still asks, and offers Try again instead of claiming there are no societies', async () => {
      onlineManager.setOnline(false);
      (getUnwrappedArray as jest.Mock)
        .mockRejectedValueOnce(new Error('Could not reach the server.'))
        .mockResolvedValue(societies);
      renderAuth(<SocietySelectScreen />);

      fireEvent.press(await screen.findByRole('button', { name: 'Try again' }));
      expect(screen.queryByText('No societies yet')).toBeNull();
      expect(await screen.findByText('Green Acres')).toBeTruthy();
    });
  });
});

describe('Mobile number', () => {
  beforeEach(() => {
    mockParams.societyId = 's1';
    mockParams.societyName = 'Marzi Senior Living';
  });

  it('keeps Get OTP off until all 10 digits are in', () => {
    renderAuth(<PhoneEntryScreen />);
    fireEvent.changeText(screen.getByLabelText('Mobile number'), '98765');
    expect(screen.getByRole('button', { name: 'Get OTP' })).toBeDisabled();
  });

  it('sends +91 and the bare digits, then moves to the code', async () => {
    post.mockResolvedValue({});
    renderAuth(<PhoneEntryScreen />);
    fireEvent.changeText(screen.getByLabelText('Mobile number'), '98765 43210');
    expect(screen.getByDisplayValue('98765 43210')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Get OTP' }));
    });
    expect(post).toHaveBeenCalledWith('/auth/send-otp', {
      phone: '+919876543210',
      societyId: 's1',
    });
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/(auth)/otp-verify',
      params: { phone: '9876543210', societyId: 's1' },
    });
  });

  it('reads Indian numerals as digits', async () => {
    post.mockResolvedValue({});
    renderAuth(<PhoneEntryScreen />);
    fireEvent.changeText(screen.getByLabelText('Mobile number'), '९८७६५४३२१०');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Get OTP' }));
    });
    expect(post).toHaveBeenCalledWith(
      '/auth/send-otp',
      expect.objectContaining({ phone: '+919876543210' }),
    );
  });

  it('says why a number was refused, under the field', async () => {
    post.mockRejectedValue(new Error('403'));
    mockOtpError.message = 'This number is not registered as staff for this society.';
    renderAuth(<PhoneEntryScreen />);
    fireEvent.changeText(screen.getByLabelText('Mobile number'), '9876543210');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Get OTP' }));
    });
    expect(screen.getByText(mockOtpError.message)).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('goes back to the society step when it has no society', async () => {
    delete mockParams.societyId;
    renderAuth(<PhoneEntryScreen />);
    fireEvent.changeText(screen.getByLabelText('Mobile number'), '9876543210');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Get OTP' }));
    });
    expect(router.replace).toHaveBeenCalledWith('/(auth)/society-select');
    expect(post).not.toHaveBeenCalled();
  });

  it('draws its card from the dark palette at night', () => {
    renderAuth(<PhoneEntryScreen />);
    expect(sheetColour()).toBe(palettes.light.card);
    screen.unmount();
    mockScheme.colorScheme = 'dark';
    renderAuth(<PhoneEntryScreen />);
    expect(sheetColour()).toBe(palettes.dark.card);
  });
});

describe('The code', () => {
  beforeEach(() => {
    mockParams.phone = '9876543210';
    mockParams.societyId = 's1';
    useLockStore.setState({ hasPin: false });
  });

  it('checks the code once 4 digits are in, then asks for a PIN', async () => {
    post.mockResolvedValue({
      accessToken: 'tok',
      refreshToken: 'ref',
      user: { id: 'u1', name: 'Asha', phone: '+919876543210', role: 'GUARD', societyId: 's1' },
    });
    renderAuth(<OtpVerifyScreen />);
    await act(async () => {
      fireEvent.changeText(screen.getByLabelText('Enter the 4 digit code'), '4821');
    });
    expect(post).toHaveBeenCalledWith('/auth/verify-otp', {
      phone: '+919876543210',
      otp: '4821',
      societyId: 's1',
      client: 'staff',
    });
    expect(mockSetAuth).toHaveBeenCalledWith(
      'tok',
      'ref',
      expect.objectContaining({ id: 'u1', role: 'GUARD' }),
    );
    expect(router.replace).toHaveBeenCalledWith('/(auth)/pin-setup');
  });

  it('says a wrong code is wrong and clears the boxes', async () => {
    post.mockRejectedValue(new Error('400'));
    renderAuth(<OtpVerifyScreen />);
    const field = screen.getByLabelText('Enter the 4 digit code');
    await act(async () => {
      fireEvent.changeText(field, '1111');
    });
    expect(screen.getByText('That code is not right.')).toBeTruthy();
    expect(screen.getByLabelText('Enter the 4 digit code').props.value).toBe('');
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('offers a new code at once when the old one expired', async () => {
    post.mockRejectedValueOnce(new Error('410')).mockResolvedValue({});
    mockOtpError.kind = 'expired';
    mockOtpError.message = 'That code has expired.';
    renderAuth(<OtpVerifyScreen />);
    await act(async () => {
      fireEvent.changeText(screen.getByLabelText('Enter the 4 digit code'), '1111');
    });
    await act(async () => {
      fireEvent.press(screen.getByRole('link', { name: 'Resend code' }));
    });
    expect(post).toHaveBeenLastCalledWith('/auth/send-otp', {
      phone: '+919876543210',
      societyId: 's1',
    });
  });
});

describe('PIN setup', () => {
  async function enter(label: string, digits: string) {
    await act(async () => {
      fireEvent.changeText(screen.getByLabelText(label), digits);
    });
  }

  it('asks twice, saves the PIN and opens the app', async () => {
    renderAuth(<PinSetupScreen />);
    await enter('Choose a 4-digit PIN', '2580');
    fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    await enter('Re-enter your PIN', '2580');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Save PIN' }));
    });
    expect(setPin).toHaveBeenCalledWith('2580');
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/(tabs)'));
  });

  // Android keeps the hidden field focused after its keyboard is closed, and
  // focus() on a focused field does nothing: on the confirm step the dots
  // could not bring the keyboard back, and sign-in could not be finished.
  it('brings the keyboard back when the dots are tapped after it was closed', async () => {
    const input = TextInput.prototype as unknown as Record<
      'isFocused' | 'blur' | 'focus',
      jest.Mock
    >;
    renderAuth(<PinSetupScreen />);
    await enter('Choose a 4-digit PIN', '2580');
    fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    input.isFocused.mockReturnValue(true);
    try {
      input.blur.mockClear();
      input.focus.mockClear();
      fireEvent.press(screen.getByRole('button', { name: 'Edit PIN' }));
      expect(input.blur).toHaveBeenCalled();
      await waitFor(() => expect(input.focus).toHaveBeenCalled());
    } finally {
      input.isFocused.mockReset();
    }
  });

  it('does not save a second PIN that differs', async () => {
    renderAuth(<PinSetupScreen />);
    await enter('Choose a 4-digit PIN', '2580');
    fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    await enter('Re-enter your PIN', '1111');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Save PIN' }));
    });
    expect(screen.getByText(/Those PINs are different/)).toBeTruthy();
    expect(setPin).not.toHaveBeenCalled();
  });

  it('warns about a PIN that is easy to guess', async () => {
    renderAuth(<PinSetupScreen />);
    await enter('Choose a 4-digit PIN', '1234');
    expect(screen.getByText(/easy to guess/)).toBeTruthy();
  });
});
