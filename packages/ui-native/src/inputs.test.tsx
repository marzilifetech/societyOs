/**
 * Inputs and decisions: text fields, the segmented control, the website's
 * media card and the confirm dialog. The properties that matter for this
 * audience: a label that is always visible (a placeholder disappears the
 * moment you type), an error that is announced and not only red, a control
 * edge you can actually see, and a confirm step before anything irreversible.
 */

import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { palettes, tones } from '@marzi/tokens/native';
import type {
  ComponentContract,
  ConfirmDialogProps,
  MediaCardProps,
  SegmentedControlProps,
  TextFieldProps,
} from '@marzi/ui-core';

import { ConfirmDialog } from './ConfirmDialog';
import { DateField } from './DateField';
import { MediaCard } from './MediaCard';
import { SegmentedControl } from './SegmentedControl';
import { TextField } from './TextField';
import { TokensProvider } from './useTokens';

const contracts: [
  ComponentContract<TextFieldProps>,
  ComponentContract<MediaCardProps>,
  ComponentContract<ConfirmDialogProps>,
] = [TextField, MediaCard, ConfirmDialog];
const segmented: ComponentContract<SegmentedControlProps<'a' | 'b'>> = SegmentedControl;
void contracts;
void segmented;

const flat = (el: { props: { style?: unknown } }) =>
  (StyleSheet.flatten(el.props.style as never) ?? {}) as Record<string, unknown>;

describe('TextField', () => {
  it('keeps its label visible and names the input with it', () => {
    render(
      <TextField
        label="Mobile number"
        value="98765"
        onChangeText={jest.fn()}
        placeholder="10 digits"
      />,
    );
    expect(screen.getByText('Mobile number')).toBeTruthy();
    expect(screen.getByLabelText('Mobile number')).toBeTruthy();
  });

  it('has a control edge at 3:1 (border-strong), not the decorative border', () => {
    render(<TextField testID="f" label="Name" value="" onChangeText={jest.fn()} />);
    expect(flat(screen.getByTestId('f-box')).borderColor).toBe(palettes.light['border-strong']);
  });

  it('turns the edge destructive and announces the error in words', () => {
    render(
      <TextField
        testID="f"
        label="Mobile number"
        value="12"
        onChangeText={jest.fn()}
        error="Enter all 10 digits"
      />,
    );
    expect(flat(screen.getByTestId('f-box')).borderColor).toBe(tones.danger.ink);
    const err = screen.getByText('Enter all 10 digits');
    expect(err).toBeTruthy();
    expect(screen.getByTestId('f-error').props.accessibilityLiveRegion).toBe('polite');
  });

  it('shows a prefix such as +91, and is at least the control height in senior mode', () => {
    render(
      <TokensProvider scale="senior">
        <TextField
          testID="f"
          label="Mobile number"
          prefix="+91"
          value=""
          onChangeText={jest.fn()}
        />
      </TokensProvider>,
    );
    expect(screen.getByText('+91')).toBeTruthy();
    expect(flat(screen.getByTestId('f-box')).minHeight).toBeGreaterThanOrEqual(56);
  });

  it('passes typing through', () => {
    const onChangeText = jest.fn();
    render(<TextField label="Name" value="" onChangeText={onChangeText} />);
    fireEvent.changeText(screen.getByLabelText('Name'), 'Asha');
    expect(onChangeText).toHaveBeenCalledWith('Asha');
  });

  it('takes several lines when asked, starting at the top and showing room for them', () => {
    render(<TextField label="Note" value="" onChangeText={jest.fn()} multiline lines={4} />);
    const input = screen.getByLabelText('Note');
    expect(input.props.multiline).toBe(true);
    expect(input.props.textAlignVertical).toBe('top');
    // Four lines of the body size, not one row that grows only once typed in.
    expect(flat(input).minHeight).toBeGreaterThanOrEqual(4 * 18);
  });

  it('stays one line by default', () => {
    render(<TextField label="Name" value="" onChangeText={jest.fn()} />);
    expect(screen.getByLabelText('Name').props.multiline).toBeFalsy();
  });

  it('says when it gains and loses focus, so a screen can mask a number at rest', () => {
    const onFocus = jest.fn();
    const onBlur = jest.fn();
    render(
      <TextField
        label="Aadhaar"
        value=""
        onChangeText={jest.fn()}
        onFocus={onFocus}
        onBlur={onBlur}
      />,
    );
    fireEvent(screen.getByLabelText('Aadhaar'), 'focus');
    expect(onFocus).toHaveBeenCalledTimes(1);
    fireEvent(screen.getByLabelText('Aadhaar'), 'blur');
    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  // iOS autofills from textContentType, not autoComplete: without it, a field
  // takes whatever the one before it took — a phone number into the email.
  it('names the field for iOS autofill from its autoComplete, and capitalises to suit', () => {
    render(
      <>
        <TextField label="Name" value="" onChangeText={jest.fn()} autoComplete="name" />
        <TextField label="Email" value="" onChangeText={jest.fn()} autoComplete="email" />
        <TextField label="Mobile" value="" onChangeText={jest.fn()} autoComplete="tel" />
      </>,
    );
    expect(screen.getByLabelText('Name').props.textContentType).toBe('name');
    expect(screen.getByLabelText('Name').props.autoCapitalize).toBe('words');
    expect(screen.getByLabelText('Email').props.textContentType).toBe('emailAddress');
    expect(screen.getByLabelText('Email').props.autoCapitalize).toBe('none');
    expect(screen.getByLabelText('Email').props.autoCorrect).toBe(false);
    expect(screen.getByLabelText('Mobile').props.textContentType).toBe('telephoneNumber');
  });
});

describe('SegmentedControl', () => {
  const options = [
    { value: 'today', label: 'Today' },
    { value: 'week', label: 'This week' },
  ] as const;

  it('is a tab list whose selected tab is announced, and changes on press', () => {
    const onChange = jest.fn();
    render(
      <SegmentedControl
        options={[...options]}
        value="today"
        onChange={onChange}
        accessibilityLabel="Period"
      />,
    );
    expect(screen.getByRole('tab', { name: 'Today' }).props.accessibilityState.selected).toBe(true);
    fireEvent.press(screen.getByRole('tab', { name: 'This week' }));
    expect(onChange).toHaveBeenCalledWith('week');
  });

  it('keeps every option at the 48px target, not only the track', () => {
    render(
      <SegmentedControl
        options={[...options]}
        value="today"
        onChange={jest.fn()}
        accessibilityLabel="Period"
      />,
    );
    for (const tab of screen.getAllByRole('tab')) {
      expect(StyleSheet.flatten(tab.props.style).minHeight).toBeGreaterThanOrEqual(48);
    }
  });
});

describe('MediaCard', () => {
  it('is one named button with its photo described, tagline in maroon', () => {
    const onPress = jest.fn();
    render(
      <MediaCard
        image="https://example.com/yoga.jpg"
        imageAlt="Residents doing yoga in the garden"
        title="Morning yoga"
        tagline="Every Saturday, 7 am"
        badge="This week"
        actionLabel="Explore"
        onPress={onPress}
      />,
    );
    fireEvent.press(screen.getByRole('button', { name: /Morning yoga/ }));
    expect(onPress).toHaveBeenCalled();
    expect(screen.getByLabelText('Residents doing yoga in the garden')).toBeTruthy();
    expect(flat(screen.getByText('Every Saturday, 7 am')).color).toBe(palettes.light.primary);
  });
});

describe('ConfirmDialog', () => {
  it('asks before an irreversible action, with a destructive confirm and a way out', () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    render(
      <ConfirmDialog
        visible
        destructive
        title="Cancel this booking?"
        body="The slot will go to the next person on the waitlist."
        confirmLabel="Cancel booking"
        cancelLabel="Keep it"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );
    expect(screen.getByText('Cancel this booking?')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Keep it' }));
    expect(onCancel).toHaveBeenCalled();
    fireEvent.press(screen.getByRole('button', { name: 'Cancel booking' }));
    expect(onConfirm).toHaveBeenCalled();
  });

  it('renders nothing when not visible', () => {
    render(
      <ConfirmDialog
        visible={false}
        title="x"
        confirmLabel="y"
        onConfirm={jest.fn()}
        onCancel={jest.fn()}
      />,
    );
    expect(screen.queryByText('x')).toBeNull();
  });
});

describe('DateField, system appearance', () => {
  it('matches a text field: visible label, 3:1 edge, the value read out', () => {
    render(
      <DateField appearance="system" label="First day" value="2026-12-09" onChange={jest.fn()} />,
    );
    expect(screen.getByText('First day')).toBeTruthy();
    const trigger = screen.getByRole('button', { name: 'Pick First day' });
    expect(flat(trigger).borderColor).toBe(palettes.light['border-strong']);
    expect(trigger.props.accessibilityValue).toEqual({ text: '9 Dec 2026' });
  });

  it('says what is wrong in words, with a destructive edge', () => {
    render(
      <DateField
        appearance="system"
        label="Last day"
        value="2026-12-01"
        onChange={jest.fn()}
        error="The last day can’t be before the first."
      />,
    );
    expect(screen.getByText('The last day can’t be before the first.')).toBeTruthy();
    expect(flat(screen.getByRole('button', { name: 'Pick Last day' })).borderColor).toBe(
      tones.danger.ink,
    );
  });

  it('draws from the dark palette at night', () => {
    render(
      <TokensProvider scheme="dark">
        <DateField appearance="system" label="First day" value={null} onChange={jest.fn()} />
      </TokensProvider>,
    );
    const trigger = screen.getByRole('button', { name: 'Pick First day' });
    expect(flat(trigger).backgroundColor).toBe(palettes.dark.card);
  });
});
