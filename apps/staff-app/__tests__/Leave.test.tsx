/**
 * Staff → Leave (request, history with balance, holidays), on the design system.
 *
 * What would make these fail: a request sent with the wrong field names (the
 * API is `type/startDate/endDate`); a request the balance cannot cover let
 * through; the reason the button is disabled left unsaid; a failure shown as
 * a modal; the balance per type not reachable from anywhere (it lived on an
 * orphan screen); a status carried by colour alone; a failed load shown as
 * "nothing here" (holidays swallowed every error into an empty list);
 * light-only colours at night.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';
import { ToastHost } from '@marzi/ui-native';

const mockParams: { type?: string } = {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => mockParams,
  Stack: { Screen: () => null },
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
  initReactI18next: { type: '3rdParty', init: jest.fn() },
}));
const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));

const mockBalance = jest.fn();
const mockLeaves = jest.fn();
jest.mock('../src/lib/unwrapped-get', () => ({
  getUnwrapped: (...args: unknown[]) => mockBalance(...args),
  getUnwrappedArray: (...args: unknown[]) => mockLeaves(...args),
}));
const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));

import HolidaysScreen from '../app/leave/holidays';
import LeaveHistoryScreen from '../app/leave/history';
import LeaveRequestScreen from '../app/leave/new';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';
import { todayIst } from '../src/lib/leave';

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

const BALANCE = {
  CASUAL: { used: 4, total: 12 },
  MEDICAL: { used: 0, total: 6 },
  PRIVILEGE: { used: 15, total: 15 },
};

const leave = (id: string, status: string, extra: Record<string, unknown> = {}) => ({
  id,
  type: 'CASUAL',
  startDate: '2026-11-10',
  endDate: '2026-11-11',
  reason: 'Family wedding in the village',
  status,
  adminNote: null,
  createdAt: '2026-11-01T04:30:00.000Z',
  ...extra,
});

const YEAR = new Date().getFullYear();

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockScheme.colorScheme = 'light';
  delete mockParams.type;
  mockBalance.mockResolvedValue(BALANCE);
  mockLeaves.mockResolvedValue([]);
  mockPost.mockResolvedValue({});
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

describe('request leave', () => {
  it('says what is missing, then sends the API’s field names', async () => {
    renderScreen(LeaveRequestScreen);
    const send = screen.getByRole('button', { name: 'Send request' });
    expect(send.props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByText('Choose the type of leave.')).toBeTruthy();

    fireEvent.press(screen.getByRole('radio', { name: 'Casual' }));
    expect(await screen.findByText('1 day of leave. 7 Casual days left after this.')).toBeTruthy();
    expect(screen.getByText('Write a reason: at least 10 letters.')).toBeTruthy();

    fireEvent.changeText(screen.getByLabelText('Reason'), ' Family wedding in the village ');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send request' }));
    });
    const today = todayIst();
    expect(mockPost).toHaveBeenCalledWith('/staff/leave', {
      type: 'CASUAL',
      startDate: today,
      endDate: today,
      reason: 'Family wedding in the village',
    });
    expect(router.replace).toHaveBeenCalledWith('/leave/history');
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('will not send a request the balance cannot cover', async () => {
    renderScreen(LeaveRequestScreen);
    fireEvent.press(screen.getByRole('radio', { name: 'Privilege' }));
    fireEvent.changeText(screen.getByLabelText('Reason'), 'Family wedding in the village');
    expect(await screen.findByText('No Privilege days left this year.')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Send request' }).props.accessibilityState,
    ).toMatchObject({ disabled: true });
  });

  it('starts on the type it was opened for', async () => {
    mockParams.type = 'MEDICAL';
    renderScreen(LeaveRequestScreen);
    expect(screen.getByRole('radio', { name: 'Medical' }).props.accessibilityState).toMatchObject({
      checked: true,
    });
    expect(await screen.findByText('1 day of leave. 5 Medical days left after this.')).toBeTruthy();
  });

  it('shows a failure beside the button', async () => {
    mockPost.mockRejectedValueOnce(new Error('You already have leave on these dates'));
    renderScreen(LeaveRequestScreen);
    fireEvent.press(screen.getByRole('radio', { name: 'Casual' }));
    fireEvent.changeText(screen.getByLabelText('Reason'), 'Family wedding in the village');
    await screen.findByText('1 day of leave. 7 Casual days left after this.');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send request' }));
    });
    expect(await screen.findByText('You already have leave on these dates')).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('draws from the dark palette at night', () => {
    mockScheme.colorScheme = 'dark';
    renderScreen(LeaveRequestScreen);
    const bg = StyleSheet.flatten(
      screen.getByTestId('staff-leave-new').props.style,
    ).backgroundColor;
    expect(bg).toBe(palettes.dark.background);
  });
});

describe('history', () => {
  it('shows what is left of each type, and each request’s state in words', async () => {
    mockLeaves.mockResolvedValue([
      leave('l1', 'PENDING'),
      leave('l2', 'REJECTED', { type: 'MEDICAL', adminNote: 'Short-staffed that week' }),
    ]);
    renderScreen(LeaveHistoryScreen);
    expect(await screen.findByText('Leave left this year')).toBeTruthy();
    expect(screen.getByLabelText('Casual: 8 of 12 days left')).toBeTruthy();
    expect(screen.getByLabelText('Privilege: 0 of 15 days left')).toBeTruthy();
    expect(await screen.findByText('Short-staffed that week')).toBeTruthy();
    expect(within(screen.getByTestId('leave-l1')).getByText('Pending')).toBeTruthy();
    expect(within(screen.getByTestId('leave-l2')).getByText('Rejected')).toBeTruthy();
  });

  it('filters by state', async () => {
    mockLeaves.mockResolvedValue([leave('l1', 'PENDING'), leave('l2', 'APPROVED')]);
    renderScreen(LeaveHistoryScreen);
    await screen.findByTestId('leave-l1');
    fireEvent.press(screen.getByRole('radio', { name: 'Approved' }));
    expect(screen.queryByTestId('leave-l1')).toBeNull();
    expect(within(screen.getByTestId('leave-l2')).getByText('Approved')).toBeTruthy();
  });

  it('leads to a new request and to the holiday calendar', async () => {
    renderScreen(LeaveHistoryScreen);
    expect(await screen.findByText('No leave requests yet')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Request leave' }));
    expect(router.push).toHaveBeenCalledWith('/leave/new');
    fireEvent.press(screen.getByRole('link', { name: 'Holiday calendar' }));
    expect(router.push).toHaveBeenCalledWith('/leave/holidays');
  });

  it('says when the list could not be loaded', async () => {
    mockLeaves.mockRejectedValue(new Error('Network Error'));
    renderScreen(LeaveHistoryScreen);
    expect(await screen.findByText('Network Error')).toBeTruthy();
    expect(screen.queryByText('No leave requests yet')).toBeNull();
  });

  it('draws from the dark palette at night', async () => {
    mockScheme.colorScheme = 'dark';
    renderScreen(LeaveHistoryScreen);
    await screen.findByText('No leave requests yet');
    const bg = StyleSheet.flatten(
      screen.getByTestId('staff-leave-history').props.style,
    ).backgroundColor;
    expect(bg).toBe(palettes.dark.background);
  });
});

describe('holidays', () => {
  const holidays = [
    { id: 'h1', date: `${YEAR}-01-26`, name: 'Republic Day' },
    { id: 'h2', date: `${YEAR}-03-14`, name: 'Holi', isOptional: true },
  ];

  it('lists holidays by month, can hide optional ones, and changes year', async () => {
    mockGet.mockResolvedValue(holidays);
    renderScreen(HolidaysScreen);
    expect(await screen.findByText('Republic Day')).toBeTruthy();
    expect(screen.getByText(`January ${YEAR}`)).toBeTruthy();
    expect(screen.getByText('Optional')).toBeTruthy();
    expect(mockGet).toHaveBeenCalledWith(`/staff/holidays?year=${YEAR}`);

    fireEvent.press(screen.getByRole('switch', { name: 'Show optional holidays' }));
    expect(screen.queryByText('Holi')).toBeNull();

    fireEvent.press(screen.getByRole('tab', { name: String(YEAR + 1) }));
    await screen.findByText('Republic Day');
    expect(mockGet).toHaveBeenCalledWith(`/staff/holidays?year=${YEAR + 1}`);
  });

  it('says when the calendar could not be loaded, rather than "no holidays"', async () => {
    mockGet.mockRejectedValue(new Error('Network Error'));
    renderScreen(HolidaysScreen);
    expect(await screen.findByText('Network Error')).toBeTruthy();
    expect(screen.queryByText(/No holidays/)).toBeNull();
  });

  it('draws from the dark palette at night', async () => {
    mockScheme.colorScheme = 'dark';
    mockGet.mockResolvedValue([]);
    renderScreen(HolidaysScreen);
    expect(await screen.findByText(`No holidays listed for ${YEAR}`)).toBeTruthy();
    const bg = StyleSheet.flatten(screen.getByTestId('staff-holidays').props.style).backgroundColor;
    expect(bg).toBe(palettes.dark.background);
  });
});
