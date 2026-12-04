/**
 * Chips, switches, the OTP field, the bottom sheet, toasts and spacing.
 *
 * The rules being pinned: a choice announces whether it is selected; a switch
 * is named by its visible label; the OTP field is ONE input (autofill and
 * backspace just work) that reopens the keyboard on Android and rings the box
 * to type in after a wrong code; a sheet can always be closed with a visible
 * button; a toast stays long enough to read (≥ 4 s) and is announced.
 */

import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import {
  AccessibilityInfo,
  Keyboard,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
} from 'react-native';

import { tones } from '@marzi/tokens/native';
import type {
  BottomSheetProps,
  ChipGroupProps,
  ComponentContract,
  OtpFieldProps,
  SwitchRowProps,
} from '@marzi/ui-core';

import { BottomSheet } from './BottomSheet';
import { ChipGroup } from './ChipGroup';
import { OtpField } from './OtpField';
import { Divider, Inline, Stack } from './Stack';
import { SwitchRow } from './SwitchRow';
import { ToastHost, useToast } from './Toast';

const contracts: [
  ComponentContract<ChipGroupProps<'a'>>,
  ComponentContract<SwitchRowProps>,
  ComponentContract<OtpFieldProps>,
  ComponentContract<BottomSheetProps>,
] = [ChipGroup, SwitchRow, OtpField, BottomSheet];
void contracts;

describe('ChipGroup', () => {
  const options = [
    { value: 'open', label: 'Open' },
    { value: 'closed', label: 'Closed' },
  ] as const;

  it('single-select: replaces the selection and announces it', () => {
    const onChange = jest.fn();
    render(
      <ChipGroup
        options={[...options]}
        value={['open']}
        onChange={onChange}
        accessibilityLabel="Status"
      />,
    );
    expect(screen.getByRole('radio', { name: 'Open' }).props.accessibilityState.checked).toBe(true);
    fireEvent.press(screen.getByRole('radio', { name: 'Closed' }));
    expect(onChange).toHaveBeenCalledWith(['closed']);
  });

  it('marks a selected chip with a tick, not colour alone, at the 48px target', () => {
    render(
      <ChipGroup
        options={[...options]}
        value={['open']}
        onChange={jest.fn()}
        accessibilityLabel="Status"
      />,
    );
    const open = screen.getByRole('radio', { name: 'Open' });
    const closed = screen.getByRole('radio', { name: 'Closed' });
    expect(within(open).queryByText('checkmark', { includeHiddenElements: true })).not.toBeNull();
    expect(within(closed).queryByText('checkmark', { includeHiddenElements: true })).toBeNull();
    for (const chip of [open, closed]) {
      expect(StyleSheet.flatten(chip.props.style).minHeight).toBeGreaterThanOrEqual(48);
    }
  });

  it('multi-select: toggles', () => {
    const onChange = jest.fn();
    render(
      <ChipGroup
        multiple
        options={[...options]}
        value={['open']}
        onChange={onChange}
        accessibilityLabel="Status"
      />,
    );
    fireEvent.press(screen.getByRole('checkbox', { name: 'Open' }));
    expect(onChange).toHaveBeenCalledWith([]);
  });
});

describe('SwitchRow', () => {
  it('is ONE switch, named by its visible label and described', () => {
    render(
      <SwitchRow
        label="Quiet hours"
        description="No sounds 10 pm–7 am"
        value={false}
        onValueChange={jest.fn()}
      />,
    );
    const sw = screen.getByRole('switch', { name: 'Quiet hours' });
    expect(sw.props.accessibilityHint).toBe('No sounds 10 pm–7 am');
    expect(sw.props.accessibilityState).toEqual(expect.objectContaining({ checked: false }));
    expect(screen.getAllByRole('switch')).toHaveLength(1);
  });

  it('toggles from anywhere on the row — the system switch alone is under 48px', () => {
    const onValueChange = jest.fn();
    render(<SwitchRow label="Quiet hours" value={false} onValueChange={onValueChange} />);
    fireEvent.press(screen.getByText('Quiet hours'));
    expect(onValueChange).toHaveBeenCalledWith(true);
  });

  it('still flips from the switch itself', () => {
    const onValueChange = jest.fn();
    render(<SwitchRow label="Quiet hours" value onValueChange={onValueChange} testID="row" />);
    fireEvent(
      screen.getByTestId('row-switch', { includeHiddenElements: true }),
      'valueChange',
      false,
    );
    expect(onValueChange).toHaveBeenCalledWith(false);
  });

  it('does nothing while disabled', () => {
    const onValueChange = jest.fn();
    render(<SwitchRow label="Quiet hours" value={false} onValueChange={onValueChange} disabled />);
    fireEvent.press(screen.getByText('Quiet hours'));
    expect(onValueChange).not.toHaveBeenCalled();
  });
});

describe('OtpField', () => {
  beforeEach(() => {
    jest
      .spyOn(globalThis, 'requestAnimationFrame')
      .mockImplementation((cb: (time: number) => void) => {
        cb(0);
        return 0;
      });
  });
  afterEach(() => jest.restoreAllMocks());

  it('is one input that keeps only ASCII digits, up to the length', () => {
    const onChange = jest.fn();
    render(<OtpField value="" onChange={onChange} length={4} />);
    fireEvent.changeText(screen.getByLabelText('Enter the 4 digit code'), '९८७६5');
    expect(onChange).toHaveBeenCalledWith('9876');
  });

  it('rings the box to type next in destructive after a wrong code', () => {
    render(<OtpField testID="otp" value="" onChange={jest.fn()} length={4} error />);
    fireEvent(screen.getByLabelText('Enter the 4 digit code'), 'focus');
    const first = StyleSheet.flatten(
      screen.getByTestId('otp-box-0', { includeHiddenElements: true }).props.style,
    );
    expect(first.borderColor).toBe(tones.danger.ink);
    expect(first.borderWidth).toBe(3);
  });

  it('brings the keyboard back when the boxes are tapped, even if the input already has focus', () => {
    const focus = jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => undefined);
    const blur = jest.spyOn(TextInput.prototype, 'blur').mockImplementation(() => undefined);
    jest.spyOn(TextInput.prototype, 'isFocused').mockReturnValue(true);
    jest.spyOn(Keyboard, 'isVisible').mockReturnValue(false);
    render(<OtpField testID="otp" value="" onChange={jest.fn()} length={4} />);
    fireEvent.press(screen.getByTestId('otp-boxes', { includeHiddenElements: true }));
    expect(blur).toHaveBeenCalled();
    expect(focus).toHaveBeenCalled();
  });
});

describe('BottomSheet', () => {
  it('can always be closed with a visible, named button', async () => {
    const onClose = jest.fn();
    render(
      <BottomSheet visible title="Choose a slot" onClose={onClose}>
        <RNText>SLOTS</RNText>
      </BottomSheet>,
    );
    await act(async () => undefined); // let the reduce-motion answer land
    expect(screen.getByRole('header', { name: 'Choose a slot' })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('Toast', () => {
  function Trigger({ message }: { message: string }) {
    const toast = useToast();
    return <RNText onPress={() => toast.show({ message, tone: 'success' })}>SHOW</RNText>;
  }

  it('shows the message, announces it, and stays at least 4 seconds', () => {
    jest.useFakeTimers();
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    render(
      <ToastHost>
        <Trigger message="Visitor approved" />
      </ToastHost>,
    );
    fireEvent.press(screen.getByText('SHOW'));
    expect(screen.getByText('Visitor approved')).toBeTruthy();
    expect(announce).toHaveBeenCalledWith('Visitor approved');
    act(() => jest.advanceTimersByTime(3900));
    expect(screen.queryByText('Visitor approved')).toBeTruthy();
    act(() => jest.advanceTimersByTime(2000));
    expect(screen.queryByText('Visitor approved')).toBeNull();
    jest.useRealTimers();
  });
});

describe('Stack, Inline, Divider', () => {
  it('space children with token gaps', () => {
    render(
      <>
        <Stack testID="s" gap="lg">
          <View />
        </Stack>
        <Inline testID="i" gap="sm">
          <View />
        </Inline>
        <Divider testID="d" />
      </>,
    );
    expect(StyleSheet.flatten(screen.getByTestId('s').props.style).gap).toBe(20);
    expect(StyleSheet.flatten(screen.getByTestId('i').props.style)).toEqual(
      expect.objectContaining({ flexDirection: 'row', gap: 8 }),
    );
    expect(screen.getByTestId('d', { includeHiddenElements: true })).toBeTruthy();
  });
});
