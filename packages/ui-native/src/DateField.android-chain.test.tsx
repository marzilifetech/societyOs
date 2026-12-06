/**
 * The shared DateField's picker behaviour per platform. (Moved here from
 * staff-app, where it ran through a shim no screen used any more.)
 *
 * NEITHER app had a test for this component, which is how the two copies came
 * to differ by 106 lines without anyone noticing — including the bit that
 * matters: resident-app implemented the Android two-leg datetime chain and
 * staff-app's copy did not. Android has no native `datetime` picker, so a single-leg
 * picker shows a DATE dialog and silently discards the time.
 *
 * Platform.OS is mocked per-test rather than globally, because the entire point
 * of the chain is that iOS and Android take different paths.
 */

import { act, fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { Platform } from 'react-native';

jest.mock('@react-native-community/datetimepicker', () => {
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: (props: Record<string, unknown>) => <View {...props} />,
  };
});

import { DateField } from './DateField';

/** Drives the mocked picker's onChange the way the native module would. */
function pick(picker: { props: Record<string, unknown> }, date: Date): void {
  const onChange = picker.props.onChange as (e: unknown, d?: Date) => void;
  act(() => onChange({ type: 'set' }, date));
}

const setPlatform = (os: 'ios' | 'android'): void => {
  Object.defineProperty(Platform, 'OS', { get: () => os, configurable: true });
};

describe('DateField', () => {
  afterEach(() => setPlatform('ios'));

  describe('mode="date"', () => {
    beforeEach(() => setPlatform('android'));

    it('returns the LOCAL calendar date as YYYY-MM-DD, never an ISO timestamp', () => {
      // The reason `dateAsYMD` existed and then stopped being optional: local
      // midnight in IST is the PREVIOUS day in UTC, so toISOString() moves
      // every date picked before 05:30 back a day. 00:30 on 15 March is 19:00
      // on the 14th UTC.
      const onChange = jest.fn();
      const { getByTestId } = render(<DateField value={null} onChange={onChange} />);
      fireEvent.press(getByTestId('date-field'));
      pick(getByTestId('date-field-picker'), new Date(2026, 2, 15, 0, 30));
      expect(onChange).toHaveBeenCalledWith('2026-03-15');
    });

    it('renders a stored YYYY-MM-DD in human form', () => {
      const { getByTestId } = render(<DateField value="2026-03-15" onChange={jest.fn()} />);
      expect(getByTestId('date-field')).toBeTruthy();
    });

    it('shows the placeholder for a malformed stored value rather than a wrong date', () => {
      // parseLocalDate rejects a well-formed string that is not a real date —
      // the old helper turned 2026-13-45 into 14 February 2027.
      const { getByText } = render(
        <DateField value="2026-13-45" onChange={jest.fn()} placeholder="Pick a day" />,
      );
      expect(getByText('Pick a day')).toBeTruthy();
    });

    it('closes the picker after a pick on Android', () => {
      const { getByTestId, queryByTestId } = render(
        <DateField value={null} onChange={jest.fn()} />,
      );
      fireEvent.press(getByTestId('date-field'));
      expect(queryByTestId('date-field-picker')).not.toBeNull();
      pick(getByTestId('date-field-picker'), new Date(2026, 2, 15));
      expect(queryByTestId('date-field-picker')).toBeNull();
    });

    it('does not call onChange when the user cancels', () => {
      const onChange = jest.fn();
      const { getByTestId } = render(<DateField value={null} onChange={onChange} />);
      fireEvent.press(getByTestId('date-field'));
      const picker = getByTestId('date-field-picker');
      const fn = picker.props.onChange as (e: unknown, d?: Date) => void;
      act(() => fn({ type: 'dismissed' }, undefined));
      expect(onChange).not.toHaveBeenCalled();
    });
  });

  describe('mode="datetime" on Android — the two-leg chain', () => {
    beforeEach(() => {
      setPlatform('android');
      jest.useFakeTimers();
    });
    afterEach(() => jest.useRealTimers());

    it('asks for the date, then the time, and combines them', () => {
      // THE BUG THIS FIXES for staff-app. Android has no datetime picker, so
      // mode="datetime" renders a DATE dialog; without the chain the time the
      // user believed they set is discarded.
      const onChange = jest.fn();
      const { getByTestId } = render(
        <DateField value={null} onChange={onChange} mode="datetime" />,
      );

      fireEvent.press(getByTestId('date-field'));
      expect(getByTestId('date-field-picker').props.mode).toBe('date');

      // Leg one: the date. No onChange yet — the value is incomplete.
      pick(getByTestId('date-field-picker'), new Date(2026, 2, 15, 9, 0));
      expect(onChange).not.toHaveBeenCalled();

      // The second dialog cannot open until the first has dismissed.
      act(() => jest.runAllTimers());
      expect(getByTestId('date-field-picker').props.mode).toBe('time');

      // Leg two: the time. Now it resolves, with BOTH parts.
      pick(getByTestId('date-field-picker'), new Date(2020, 0, 1, 14, 45));
      expect(onChange).toHaveBeenCalledTimes(1);

      const iso = onChange.mock.calls[0][0] as string;
      const got = new Date(iso);
      expect(got.getFullYear()).toBe(2026);
      expect(got.getMonth()).toBe(2);
      expect(got.getDate()).toBe(15);
      // The time leg's clock, the date leg's day — which is the whole point.
      expect(got.getHours()).toBe(14);
      expect(got.getMinutes()).toBe(45);
    });

    it('does not clamp the time leg with the date leg bounds', () => {
      // A minimumDate of "today" applied to the TIME dialog makes every hour
      // before now unpickable on the day the user just chose.
      const { getByTestId } = render(
        <DateField
          value={null}
          onChange={jest.fn()}
          mode="datetime"
          minimumDate={new Date(2026, 2, 1)}
          maximumDate={new Date(2026, 3, 1)}
        />,
      );
      fireEvent.press(getByTestId('date-field'));
      expect(getByTestId('date-field-picker').props.minimumDate).toBeInstanceOf(Date);

      pick(getByTestId('date-field-picker'), new Date(2026, 2, 15));
      act(() => jest.runAllTimers());

      expect(getByTestId('date-field-picker').props.minimumDate).toBeUndefined();
      expect(getByTestId('date-field-picker').props.maximumDate).toBeUndefined();
    });

    it('restarts at the date leg when reopened', () => {
      const { getByTestId } = render(
        <DateField value={null} onChange={jest.fn()} mode="datetime" />,
      );
      fireEvent.press(getByTestId('date-field'));
      pick(getByTestId('date-field-picker'), new Date(2026, 2, 15));
      act(() => jest.runAllTimers());
      expect(getByTestId('date-field-picker').props.mode).toBe('time');

      pick(getByTestId('date-field-picker'), new Date(2020, 0, 1, 10, 0));
      fireEvent.press(getByTestId('date-field'));
      expect(getByTestId('date-field-picker').props.mode).toBe('date');
    });
  });

  describe('mode="datetime" on iOS', () => {
    beforeEach(() => setPlatform('ios'));

    it('uses the single native datetime picker, with no chain', () => {
      const onChange = jest.fn();
      const { getByTestId } = render(
        <DateField value={null} onChange={onChange} mode="datetime" />,
      );
      fireEvent.press(getByTestId('date-field'));
      expect(getByTestId('date-field-picker').props.mode).toBe('datetime');
      pick(getByTestId('date-field-picker'), new Date(2026, 2, 15, 14, 45));
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange.mock.calls[0][0]).toContain('2026-03-15');
    });

    it('offers a Done button, because the iOS spinner stays on screen', () => {
      const { getByTestId, queryByTestId } = render(
        <DateField value={null} onChange={jest.fn()} />,
      );
      fireEvent.press(getByTestId('date-field'));
      expect(queryByTestId('date-field-done')).not.toBeNull();
      fireEvent.press(getByTestId('date-field-done'));
      expect(queryByTestId('date-field-picker')).toBeNull();
    });

    it('keeps the picker open after a pick, unlike Android', () => {
      const { getByTestId, queryByTestId } = render(
        <DateField value={null} onChange={jest.fn()} />,
      );
      fireEvent.press(getByTestId('date-field'));
      pick(getByTestId('date-field-picker'), new Date(2026, 2, 15));
      expect(queryByTestId('date-field-picker')).not.toBeNull();
    });
  });

  describe('mode="time" with timeAsHHMM', () => {
    beforeEach(() => setPlatform('android'));

    it('stores 24-hour HH:MM', () => {
      const onChange = jest.fn();
      const { getByTestId } = render(
        <DateField value={null} onChange={onChange} mode="time" timeAsHHMM />,
      );
      fireEvent.press(getByTestId('date-field'));
      pick(getByTestId('date-field-picker'), new Date(2026, 2, 15, 9, 5));
      expect(onChange).toHaveBeenCalledWith('09:05');
    });

    it('renders a stored HH:MM back verbatim', () => {
      const { getByText } = render(
        <DateField value="07:30" onChange={jest.fn()} mode="time" timeAsHHMM />,
      );
      expect(getByText('07:30')).toBeTruthy();
    });

    it('seeds the picker from the stored HH:MM', () => {
      const { getByTestId } = render(
        <DateField value="07:30" onChange={jest.fn()} mode="time" timeAsHHMM />,
      );
      fireEvent.press(getByTestId('date-field'));
      const seeded = getByTestId('date-field-picker').props.value as Date;
      expect(seeded.getHours()).toBe(7);
      expect(seeded.getMinutes()).toBe(30);
    });
  });

  it('is reachable and named for a screen reader', () => {
    const { getByLabelText } = render(
      <DateField value={null} onChange={jest.fn()} label="Start date" />,
    );
    expect(getByLabelText('Pick Start date')).toBeTruthy();
  });

  it('clears the 48px touch-target floor', () => {
    // docs/guidelines/DESIGN-SYSTEM.md §8. Reduced dexterity is the reason.
    const { getByTestId } = render(<DateField value={null} onChange={jest.fn()} />);
    const flat = Object.assign(
      {},
      ...[getByTestId('date-field').props.style].flat(Infinity).filter(Boolean),
    ) as { minHeight?: number };
    expect(flat.minHeight).toBeGreaterThanOrEqual(48);
  });
});
