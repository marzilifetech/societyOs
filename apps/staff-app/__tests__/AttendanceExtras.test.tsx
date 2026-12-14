/**
 * Staff → My shifts and Late arrival, on the design system.
 *
 * What would make these fail: the range picker not changing what is fetched;
 * a shift's state carried by colour alone; a failed load shown as "no shifts"
 * (it was: errors were ignored); a late reason sent too short, or a failure
 * shown as a modal; light-only colours at night.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';
import { ToastHost } from '@marzi/ui-native';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  Stack: { Screen: () => null },
}));
const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));
const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));

import EarlyReasonScreen from '../app/attendance/early-reason';
import LateReasonScreen from '../app/attendance/late-reason';
import ShiftsScreen from '../app/attendance/shifts';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderScreen(Screen: () => React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <Screen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockScheme.colorScheme = 'light';
  mockPost.mockResolvedValue({});
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

describe('My shifts', () => {
  it('lists shifts with their state in words, and refetches for a range', async () => {
    mockGet.mockResolvedValue([
      {
        id: 's1',
        date: '2026-12-07',
        role: 'Main gate',
        startTime: '06:00',
        endTime: '14:00',
        status: 'COMPLETED',
      },
      {
        id: 's2',
        date: '2026-12-08',
        role: 'Night patrol',
        startTime: '22:00',
        endTime: '06:00',
        status: 'MISSED',
      },
    ]);
    renderScreen(ShiftsScreen);
    expect(await screen.findByText('Main gate')).toBeTruthy();
    expect(screen.getByText('Completed')).toBeTruthy();
    expect(screen.getByText('Missed')).toBeTruthy();
    expect(mockGet).toHaveBeenCalledWith('/staff/shifts?range=today');
    fireEvent.press(screen.getByRole('tab', { name: 'This week' }));
    expect(await screen.findByText('Main gate')).toBeTruthy();
    expect(mockGet).toHaveBeenCalledWith('/staff/shifts?range=week');
  });

  it('says when a load failed, with a retry, rather than "no shifts"', async () => {
    mockGet.mockRejectedValue(new Error('Network Error'));
    renderScreen(ShiftsScreen);
    expect(await screen.findByText('Network Error')).toBeTruthy();
    expect(screen.queryByText('No shifts in this range')).toBeNull();
    expect(screen.getByRole('button', { name: /Try again/ })).toBeTruthy();
  });

  it('draws from the dark palette at night', async () => {
    mockScheme.colorScheme = 'dark';
    mockGet.mockResolvedValue([]);
    renderScreen(ShiftsScreen);
    expect(await screen.findByText('No shifts in this range')).toBeTruthy();
    const bg = StyleSheet.flatten(screen.getByTestId('staff-shifts').props.style).backgroundColor;
    expect(bg).toBe(palettes.dark.background);
  });
});

describe('Late arrival', () => {
  it('waits for a real reason, then sends it to the supervisor', async () => {
    renderScreen(LateReasonScreen);
    const field = screen.getByLabelText('Reason for being late');
    fireEvent.changeText(field, 'Bus');
    expect(
      screen.getByRole('button', { name: 'Send reason' }).props.accessibilityState,
    ).toMatchObject({ disabled: true });
    expect(screen.getByText('Write a few words: at least 5 letters.')).toBeTruthy();
    fireEvent.changeText(field, '  Heavy traffic on the main road ');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send reason' }));
    });
    expect(mockPost).toHaveBeenCalledWith('/staff/check-in/late-reason', {
      reason: 'Heavy traffic on the main road',
    });
    expect(router.back).toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('shows a failure beside the button', async () => {
    mockPost.mockRejectedValueOnce(new Error('You are not checked in today'));
    renderScreen(LateReasonScreen);
    fireEvent.changeText(screen.getByLabelText('Reason for being late'), 'Heavy traffic');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send reason' }));
    });
    expect(await screen.findByText('You are not checked in today')).toBeTruthy();
    expect(router.back).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
  });
});

describe('Leaving early', () => {
  it('waits for a real reason, then sends it to the supervisor', async () => {
    renderScreen(EarlyReasonScreen);
    const field = screen.getByLabelText('Reason for leaving early');
    fireEvent.changeText(field, 'Ill');
    expect(
      screen.getByRole('button', { name: 'Send reason' }).props.accessibilityState,
    ).toMatchObject({ disabled: true });
    expect(screen.getByText('Write a few words: at least 5 letters.')).toBeTruthy();
    fireEvent.changeText(field, '  Daughter unwell, school called  ');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send reason' }));
    });
    expect(mockPost).toHaveBeenCalledWith('/staff/check-out/early-reason', {
      reason: 'Daughter unwell, school called',
    });
    expect(router.back).toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('keeps the reason and shows a failure beside the button', async () => {
    mockPost.mockRejectedValueOnce(new Error('Your last check-out was not early'));
    renderScreen(EarlyReasonScreen);
    fireEvent.changeText(screen.getByLabelText('Reason for leaving early'), 'Daughter unwell');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send reason' }));
    });
    expect(await screen.findByText('Your last check-out was not early')).toBeTruthy();
    expect(screen.getByLabelText('Reason for leaving early').props.value).toBe('Daughter unwell');
    expect(router.back).not.toHaveBeenCalled();
  });
});
