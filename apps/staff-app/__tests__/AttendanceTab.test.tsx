/**
 * Staff → Duty (attendance), on the design system.
 *
 * What would make these fail: check-in hidden behind the calendar; a
 * location problem shown as a dead, unexplained button instead of the reason
 * and the one action that fixes it; check-out happening on the first tap,
 * with no chance to take it back; the calendar fetched before anyone opens
 * it; light-only colours at night; an early check-out with no way to say
 * why, or asked again once answered.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) =>
      (opts?.defaultValue as string | undefined) ?? key,
    i18n: { language: 'en' },
  }),
  initReactI18next: { type: '3rdParty', init: jest.fn() },
}));

const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));

const mockAttendance = {
  todayRecord: null as null | Record<string, unknown>,
  todayPending: false,
  history: [],
  historyLoading: false,
  distance: 40,
  insideGeofence: true,
  locationIssue: null as null | string,
  refreshPosition: jest.fn(),
  checkedIn: false,
  checkedOut: false,
  checkIn: jest.fn(),
  checkOut: jest.fn(),
  isCheckingIn: false,
  isCheckingOut: false,
  notice: null as null | Record<string, unknown>,
  dismissNotice: jest.fn(),
};
const mockUseAttendance = jest.fn((..._args: unknown[]) => mockAttendance);
jest.mock('../src/hooks/useAttendance', () => ({
  useAttendance: (...args: unknown[]) => mockUseAttendance(...args),
}));
jest.mock('../src/components/attendance/MonthGrid', () => ({ MonthGrid: () => null }));
jest.mock('../src/components/attendance/DayDetailSheet', () => ({ DayDetailSheet: () => null }));
jest.mock('../src/components/attendance/HoursWorkedCard', () => ({
  HoursWorkedCard: () => {
    const { createElement } = jest.requireActual('react');
    const { Text } = jest.requireActual('react-native');
    return createElement(Text, null, 'hours-card');
  },
}));

import AttendanceScreen from '../app/(tabs)/attendance';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const renderDuty = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <DesignSystemRoot fontsReady>
        <AttendanceScreen />
      </DesignSystemRoot>
    </SafeAreaProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockScheme.colorScheme = 'light';
  Object.assign(mockAttendance, {
    todayRecord: null,
    insideGeofence: true,
    locationIssue: null,
    checkedIn: false,
    checkedOut: false,
    notice: null,
  });
});

it('checks in from the first card, without opening the calendar', () => {
  renderDuty();
  fireEvent.press(screen.getByRole('button', { name: 'duty.markCheckIn' }));
  expect(mockAttendance.checkIn).toHaveBeenCalled();
  // The calendar's history is not fetched until it is opened.
  expect(mockUseAttendance).toHaveBeenLastCalledWith(expect.any(Number), expect.any(Number), false);
});

it('shows hours worked once the calendar is opened, not before', () => {
  renderDuty();
  expect(screen.queryByText('hours-card')).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'duty.monthlyCalendar' }));
  expect(screen.getByText('hours-card')).toBeTruthy();
});

it('says why location blocks check-in, and offers the fix', () => {
  mockAttendance.locationIssue = 'blocked';
  renderDuty();
  expect(screen.getByText('Location access is needed to check in')).toBeTruthy();
  fireEvent.press(screen.getByRole('link', { name: 'Try again' }));
  expect(mockAttendance.refreshPosition).toHaveBeenCalled();
});

it('shows what stopped the last attempt on the card, with its fix, until dismissed', () => {
  const addReason = jest.fn();
  mockAttendance.notice = {
    tone: 'warning',
    title: 'duty.lateCheckInTitle',
    body: 'duty.lateCheckInBody',
    action: { label: 'duty.addReason', onPress: addReason },
  };
  renderDuty();
  expect(screen.getByText('duty.lateCheckInTitle')).toBeTruthy();
  expect(screen.getByText('duty.lateCheckInBody')).toBeTruthy();
  fireEvent.press(screen.getByRole('link', { name: 'duty.addReason' }));
  expect(addReason).toHaveBeenCalled();
  fireEvent.press(screen.getByRole('button', { name: 'Dismiss' }));
  expect(mockAttendance.dismissNotice).toHaveBeenCalled();
});

it('after an early check-out with no reason yet, links to the reason form', () => {
  Object.assign(mockAttendance, {
    checkedIn: true,
    checkedOut: true,
    todayRecord: {
      checkIn: '2026-12-14T03:30:00Z',
      checkOut: '2026-12-14T09:00:00Z',
      isEarlyDeparture: true,
    },
  });
  renderDuty();
  fireEvent.press(screen.getByRole('link', { name: 'duty.submitEarlyReason' }));
  expect(router.push).toHaveBeenCalledWith('/attendance/early-reason');
});

it('does not ask again once a reason was given, or when the check-out was on time', () => {
  Object.assign(mockAttendance, {
    checkedIn: true,
    checkedOut: true,
    todayRecord: { isEarlyDeparture: true, earlyReason: 'Daughter unwell' },
  });
  renderDuty();
  expect(screen.queryByRole('link', { name: 'duty.submitEarlyReason' })).toBeNull();
  screen.unmount();

  Object.assign(mockAttendance, { todayRecord: { isEarlyDeparture: false } });
  renderDuty();
  expect(screen.queryByRole('link', { name: 'duty.submitEarlyReason' })).toBeNull();
});

it('shows a check-out failure too, after check-in', () => {
  Object.assign(mockAttendance, {
    checkedIn: true,
    notice: { tone: 'danger', title: 'duty.couldNotCheckOut', body: 'Please try again.' },
  });
  renderDuty();
  expect(screen.getByText('duty.couldNotCheckOut')).toBeTruthy();
});

it('asks before checking out', () => {
  mockAttendance.checkedIn = true;
  renderDuty();
  fireEvent.press(screen.getByRole('button', { name: 'duty.markCheckOut' }));
  expect(mockAttendance.checkOut).not.toHaveBeenCalled();
  expect(screen.getByText('duty.checkOutConfirm')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'duty.checkOut' }));
  expect(mockAttendance.checkOut).toHaveBeenCalled();
});

it('says the day is done once both are marked', () => {
  Object.assign(mockAttendance, { checkedIn: true, checkedOut: true });
  renderDuty();
  expect(screen.getByText('duty.attendanceMarked')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'duty.markCheckOut' })).toBeNull();
});

it('opens the calendar on request, and only then fetches it', () => {
  renderDuty();
  const toggle = screen.getByRole('button', { name: 'duty.monthlyCalendar' });
  expect(toggle.props.accessibilityState).toEqual(expect.objectContaining({ expanded: false }));
  fireEvent.press(toggle);
  expect(mockUseAttendance).toHaveBeenLastCalledWith(expect.any(Number), expect.any(Number), true);
  expect(screen.getByRole('button', { name: 'Next month' })).toBeTruthy();
});

it('draws from the dark palette at night', () => {
  mockScheme.colorScheme = 'dark';
  renderDuty();
  const bg = StyleSheet.flatten(screen.getByTestId('staff-attendance').props.style).backgroundColor;
  expect(bg).toBe(palettes.dark.background);
});
