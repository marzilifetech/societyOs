/**
 * Duty → Hours worked: today, this week, this month, from the attendance the
 * server holds.
 *
 * What would make these fail: a week that began last month missing its
 * first days; an open shift not counted; days with no check-out silently
 * dropped instead of being pointed out; no loading or error state.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: { count?: number }) =>
      opts?.count !== undefined ? `${key}:${opts.count}` : key,
    i18n: { language: 'en' },
  }),
  initReactI18next: { type: '3rdParty', init: jest.fn() },
}));
jest.mock('nativewind', () => ({ useColorScheme: () => ({ colorScheme: 'light' }) }));
const mockGet = jest.fn();
jest.mock('../src/lib/unwrapped-get', () => ({
  getUnwrappedArray: (path: string) => mockGet(path),
}));

import { HoursWorkedCard } from '../src/components/attendance/HoursWorkedCard';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};
const ist = (s: string) => new Date(`${s}+05:30`);
const rec = (day: string, checkIn: string, checkOut?: string) => ({
  id: day,
  date: `${day}T00:00:00.000Z`,
  status: 'PRESENT',
  checkIn: ist(`${day}T${checkIn}`).toISOString(),
  checkOut: checkOut ? ist(checkOut).toISOString() : null,
});

function renderCard(now: Date) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <HoursWorkedCard now={now} />
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const figure = (label: string) => within(screen.getByTestId(`hours-${label}`));

beforeEach(() => mockGet.mockReset());

it('shows today, this week and this month', async () => {
  mockGet.mockResolvedValue([
    rec('2026-12-01', '09:00:00', '2026-12-01T17:00:00'),
    rec('2026-12-14', '09:00:00', '2026-12-14T17:30:00'),
    rec('2026-12-15', '09:00:00', '2026-12-15T17:00:00'),
    rec('2026-12-16', '09:00:00'),
  ]);
  renderCard(ist('2026-12-16T12:00:00'));
  expect(await screen.findByText('duty.hoursWorked')).toBeTruthy();
  expect(figure('today').getByText('3 h')).toBeTruthy();
  expect(figure('week').getByText('19 h 30 min')).toBeTruthy();
  expect(figure('month').getByText('27 h 30 min')).toBeTruthy();
  expect(mockGet).toHaveBeenCalledTimes(1);
  expect(mockGet).toHaveBeenCalledWith('/staff/attendance?month=12&year=2026');
});

it('fetches last month too when this week began in it', async () => {
  mockGet.mockImplementation(async (path: string) =>
    path.includes('month=11')
      ? [rec('2026-11-30', '09:00:00', '2026-11-30T17:00:00')]
      : [rec('2026-12-01', '09:00:00')],
  );
  renderCard(ist('2026-12-01T12:00:00'));
  expect(await screen.findByText('duty.hoursWorked')).toBeTruthy();
  expect(figure('week').getByText('11 h')).toBeTruthy();
  expect(figure('month').getByText('3 h')).toBeTruthy();
  expect(mockGet).toHaveBeenCalledWith('/staff/attendance?month=11&year=2026');
});

it('points out days with no check-out instead of counting them', async () => {
  mockGet.mockResolvedValue([rec('2026-12-14', '09:00:00')]);
  renderCard(ist('2026-12-16T12:00:00'));
  expect(await screen.findByText('duty.hoursMissingCheckOut:1')).toBeTruthy();
  expect(figure('week').getByText('0 h')).toBeTruthy();
});

it('shows a skeleton while loading', () => {
  mockGet.mockReturnValue(new Promise(() => {}));
  renderCard(ist('2026-12-16T12:00:00'));
  expect(screen.getByTestId('hours-loading')).toBeTruthy();
});

it('offers Try again when the hours cannot be loaded', async () => {
  mockGet.mockRejectedValueOnce(new Error('offline')).mockResolvedValue([]);
  renderCard(ist('2026-12-16T12:00:00'));
  expect(await screen.findByText('duty.couldNotLoadHours')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('duty.hoursWorked')).toBeTruthy();
});
