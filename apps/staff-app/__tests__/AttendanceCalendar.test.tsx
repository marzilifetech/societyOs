/**
 * Staff → Duty → the month calendar, the distance chip and a day's sheet.
 *
 * What would make these fail: a day's attendance carried by colour alone
 * (each day must say its date and its status to a screen reader); a late or
 * half day drawn like a present one; light-only colours at night; a day the
 * guard cannot open; the legend under the 12px floor; a sheet with no named
 * close.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { tones, tonesDarkResolved } from '@marzi/tokens/native';

const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));

// The real English strings, so a key missing from en.json fails here instead
// of showing "duty.legendHalfDay" to a guard.
jest.mock('react-i18next', () => {
  const en = jest.requireActual('../src/locales/en.json') as Record<string, unknown>;
  const t = (key: string, opts?: Record<string, unknown>) => {
    const found = key
      .split('.')
      .reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], en);
    if (typeof found !== 'string') return key;
    return found.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(opts?.[name] ?? ''));
  };
  return {
    useTranslation: () => ({ t, i18n: { language: 'en' } }),
    initReactI18next: { type: '3rdParty', init: jest.fn() },
  };
});

import { DayDetailSheet } from '../src/components/attendance/DayDetailSheet';
import { DistanceChip } from '../src/components/attendance/DistanceChip';
import { MonthGrid } from '../src/components/attendance/MonthGrid';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function wrap(node: ReactElement) {
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <DesignSystemRoot fontsReady>{node}</DesignSystemRoot>
    </SafeAreaProvider>,
  );
}

const records = [
  { id: 'a', date: '2026-12-01T03:30:00.000Z', status: 'PRESENT' },
  { id: 'b', date: '2026-12-02T03:30:00.000Z', status: 'PRESENT', isLate: true },
  { id: 'c', date: '2026-12-03T03:30:00.000Z', status: 'ABSENT' },
  { id: 'd', date: '2026-12-04T03:30:00.000Z', status: 'ON_LEAVE' },
  { id: 'e', date: '2026-12-05T03:30:00.000Z', status: 'HALF_DAY' },
];

const fill = (name: string) =>
  StyleSheet.flatten(screen.getByRole('button', { name }).props.style).backgroundColor;

beforeEach(() => {
  mockScheme.colorScheme = 'light';
});

describe('MonthGrid', () => {
  it('says each day’s date and attendance, not just its colour', () => {
    wrap(<MonthGrid month={12} year={2026} records={records} onTapDay={jest.fn()} />);
    expect(screen.getByRole('button', { name: '1 December, Present' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '2 December, Late' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '3 December, Absent' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '4 December, Leave' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '5 December, Half day' })).toBeTruthy();
    // A day with no record is still a day the guard can open.
    expect(screen.getByRole('button', { name: '6 December' })).toBeTruthy();
  });

  it('draws a late or half day as a warning, never like a present one', () => {
    wrap(<MonthGrid month={12} year={2026} records={records} onTapDay={jest.fn()} />);
    expect(fill('1 December, Present')).toBe(tones.success.surface);
    expect(fill('2 December, Late')).toBe(tones.warning.surface);
    expect(fill('5 December, Half day')).toBe(tones.warning.surface);
    expect(fill('3 December, Absent')).toBe(tones.danger.surface);
    expect(fill('4 December, Leave')).toBe(tones.info.surface);
  });

  it('takes the night colours in dark mode', () => {
    mockScheme.colorScheme = 'dark';
    wrap(<MonthGrid month={12} year={2026} records={records} onTapDay={jest.fn()} />);
    expect(fill('1 December, Present')).toBe(tonesDarkResolved.success.surface);
    expect(fill('3 December, Absent')).toBe(tonesDarkResolved.danger.surface);
  });

  it('opens the day that was tapped, with its record', () => {
    const onTapDay = jest.fn();
    wrap(<MonthGrid month={12} year={2026} records={records} onTapDay={onTapDay} />);
    fireEvent.press(screen.getByRole('button', { name: '2 December, Late' }));
    expect(onTapDay).toHaveBeenCalledWith('2026-12-02', records[1]);
    fireEvent.press(screen.getByRole('button', { name: '6 December' }));
    expect(onTapDay).toHaveBeenLastCalledWith('2026-12-06', undefined);
  });

  it('keeps the legend readable: every status named, nothing under 12px', () => {
    wrap(<MonthGrid month={12} year={2026} records={records} onTapDay={jest.fn()} />);
    for (const word of ['Present', 'Late', 'Half day', 'Absent', 'Leave']) {
      const size = StyleSheet.flatten(screen.getByText(word).props.style).fontSize;
      expect(size).toBeGreaterThanOrEqual(12);
    }
  });
});

describe('DistanceChip', () => {
  it('says the guard is in the society, or how far away they are', () => {
    const { rerender } = wrap(<DistanceChip meters={40} inside />);
    expect(screen.getByText('📍 In society')).toBeTruthy();
    rerender(
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <DistanceChip meters={1500} inside={false} />
        </DesignSystemRoot>
      </SafeAreaProvider>,
    );
    expect(screen.getByText('1.5 km away — get closer to check in')).toBeTruthy();
  });

  it('shows nothing before the position is known', () => {
    wrap(<DistanceChip meters={null} inside={false} />);
    expect(screen.queryByText(/away|In society/)).toBeNull();
  });
});

describe('DayDetailSheet', () => {
  const record = {
    checkIn: '2026-12-02T03:40:00.000Z',
    checkOut: '2026-12-02T12:10:00.000Z',
    isLate: true,
    lateReason: 'Bus was late',
  };

  it('heads the sheet with the day, and offers a named close', () => {
    const onClose = jest.fn();
    wrap(<DayDetailSheet visible onClose={onClose} date="2026-12-02" record={record} />);
    expect(screen.getByRole('header', { name: /2 December/ })).toBeTruthy();
    expect(screen.getByText('Bus was late')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('says so when a day has no record', () => {
    wrap(<DayDetailSheet visible onClose={jest.fn()} date="2026-12-06" record={null} />);
    expect(screen.getByText('No attendance record for this day.')).toBeTruthy();
  });
});
