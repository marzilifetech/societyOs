/**
 * Form controls on the web: TextField, DateField, Select, SegmentedControl,
 * ChipGroup, SwitchRow and Checkbox.
 *
 * The rules being pinned: every control is named by a VISIBLE label (a
 * placeholder vanishes as you type); hints, errors and a "+91" prefix are the
 * control's description; an error marks the control invalid and is announced
 * from a region that stays in the page; phones get the right keyboard; every
 * choice is a real radio, checkbox or switch, so the browser and the screen
 * reader already know how to use it; every row keeps a 48px target.
 */

import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type {
  CheckboxProps,
  ChipGroupProps,
  ComponentContract,
  SegmentedControlProps,
  SelectProps,
  SwitchRowProps,
  TextFieldProps,
} from '@marzi/ui-core';

import { Checkbox } from './Checkbox';
import { ChipGroup } from './ChipGroup';
import { DateField } from './DateField';
import { SegmentedControl } from './SegmentedControl';
import { Select } from './Select';
import { SwitchRow } from './SwitchRow';
import { TextField } from './TextField';

const contracts: [
  ComponentContract<TextFieldProps>,
  ComponentContract<SelectProps<'a'>>,
  ComponentContract<SegmentedControlProps<'a'>>,
  ComponentContract<ChipGroupProps<'a'>>,
  ComponentContract<SwitchRowProps>,
  ComponentContract<CheckboxProps>,
] = [TextField, Select, SegmentedControl, ChipGroup, SwitchRow, Checkbox];
void contracts;

/** A controlled field, as a screen would hold it. */
function Phone(props: Partial<TextFieldProps>) {
  const [value, setValue] = useState('');
  return (
    <TextField
      label="Mobile number"
      prefix="+91"
      keyboardType="phone-pad"
      value={value}
      onChangeText={setValue}
      {...props}
    />
  );
}

describe('TextField', () => {
  it('says when it gains and loses focus, as the native one does', async () => {
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    render(
      <TextField
        label="Aadhaar"
        value=""
        onChangeText={vi.fn()}
        onFocus={onFocus}
        onBlur={onBlur}
      />,
    );
    await userEvent.click(screen.getByLabelText('Aadhaar'));
    expect(onFocus).toHaveBeenCalledTimes(1);
    await userEvent.tab();
    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  it('is named by its visible label, and typing reaches the screen', async () => {
    const onChangeText = vi.fn();
    function Field() {
      const [value, setValue] = useState('');
      return (
        <TextField
          label="Full name"
          placeholder="As on your Aadhaar"
          value={value}
          onChangeText={(t) => {
            setValue(t);
            onChangeText(t);
          }}
        />
      );
    }
    render(<Field />);
    const input = screen.getByRole('textbox', { name: 'Full name' });
    await userEvent.type(input, 'Asha');
    expect(input).toHaveValue('Asha');
    expect(onChangeText).toHaveBeenLastCalledWith('Asha');
    expect(screen.getByText('Full name').tagName).toBe('LABEL');
  });

  it('describes itself with the prefix and the hint', () => {
    render(<Phone hint="We send a code to this number." />);
    const input = screen.getByRole('textbox', { name: 'Mobile number' });
    expect(input).toHaveAccessibleDescription('+91 We send a code to this number.');
  });

  it('gives a phone the phone keyboard, digits the number pad, and email the email keyboard', () => {
    render(
      <>
        <Phone />
        <TextField label="Flat" keyboardType="number-pad" value="" onChangeText={vi.fn()} />
        <TextField label="Email" keyboardType="email-address" value="" onChangeText={vi.fn()} />
        <TextField label="PIN" secureTextEntry value="" onChangeText={vi.fn()} />
      </>,
    );
    expect(screen.getByRole('textbox', { name: 'Mobile number' })).toHaveAttribute('type', 'tel');
    expect(screen.getByRole('textbox', { name: 'Flat' })).toHaveAttribute('inputmode', 'numeric');
    expect(screen.getByRole('textbox', { name: 'Email' })).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText('PIN')).toHaveAttribute('type', 'password');
  });

  it('an error marks it invalid, describes it, and is announced from a region that stays', () => {
    const { rerender } = render(
      <TextField label="Mobile number" value="98" onChangeText={vi.fn()} testID="phone" />,
    );
    const region = screen.getByTestId('phone-error');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region).toBeEmptyDOMElement();

    rerender(
      <TextField
        label="Mobile number"
        value="98"
        onChangeText={vi.fn()}
        error="Enter all 10 digits."
        testID="phone"
      />,
    );
    const input = screen.getByRole('textbox', { name: 'Mobile number' });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Enter all 10 digits.');
    expect(screen.getByTestId('phone-error')).toBe(region);
    expect(region).toHaveTextContent('Enter all 10 digits.');
  });

  it('keeps the 48px target and takes several lines when asked', () => {
    render(
      <>
        <Phone testID="phone" />
        <TextField label="Notice" multiline value="" onChangeText={vi.fn()} />
      </>,
    );
    expect(screen.getByTestId('phone-box')).toHaveClass('min-h-12');
    expect(screen.getByRole('textbox', { name: 'Notice' }).tagName).toBe('TEXTAREA');
  });
});

describe('Select', () => {
  const towers = [
    { value: 'a', label: 'Tower A' },
    { value: 'b', label: 'Tower B' },
  ] as const;

  it('is the browser’s own picker, named by its label, and reports the choice', async () => {
    const onChange = vi.fn();
    render(
      <Select
        label="Tower"
        placeholder="Choose a tower"
        value={null}
        onChange={onChange}
        options={[...towers]}
      />,
    );
    const select = screen.getByRole('combobox', { name: 'Tower' });
    expect(select.tagName).toBe('SELECT');
    expect(select).toHaveDisplayValue('Choose a tower');
    await userEvent.selectOptions(select, 'Tower B');
    expect(onChange).toHaveBeenCalledWith('b');
  });

  it('an error marks it invalid and describes it', () => {
    render(
      <Select
        label="Tower"
        value={null}
        onChange={vi.fn()}
        options={[...towers]}
        error="Choose your tower."
      />,
    );
    const select = screen.getByRole('combobox', { name: 'Tower' });
    expect(select).toHaveAttribute('aria-invalid', 'true');
    expect(select).toHaveAccessibleDescription('Choose your tower.');
  });
});

describe('SegmentedControl', () => {
  it('is a named group of real radios: the browser handles keys, the reader says “1 of 3”', async () => {
    function Period() {
      const [value, setValue] = useState<'today' | 'week' | 'month'>('today');
      return (
        <SegmentedControl
          accessibilityLabel="Period"
          value={value}
          onChange={setValue}
          options={[
            { value: 'today', label: 'Today' },
            { value: 'week', label: 'This week' },
            { value: 'month', label: 'This month' },
          ]}
        />
      );
    }
    render(<Period />);
    expect(screen.getByRole('radiogroup', { name: 'Period' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Today' })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: 'This week' }));
    expect(screen.getByRole('radio', { name: 'This week' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Today' })).not.toBeChecked();
  });
});

describe('ChipGroup', () => {
  const options = [
    { value: 'open', label: 'Open' },
    { value: 'closed', label: 'Closed' },
  ] as const;

  it('single choice: radios', async () => {
    const onChange = vi.fn();
    render(
      <ChipGroup
        accessibilityLabel="Status"
        options={[...options]}
        value={['open']}
        onChange={onChange}
      />,
    );
    expect(screen.getByRole('radiogroup', { name: 'Status' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Closed' }));
    expect(onChange).toHaveBeenCalledWith(['closed']);
  });

  it('several choices: checkboxes that add and remove', async () => {
    const onChange = vi.fn();
    render(
      <ChipGroup
        multiple
        accessibilityLabel="Status"
        options={[...options]}
        value={['open']}
        onChange={onChange}
      />,
    );
    expect(screen.getByRole('group', { name: 'Status' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Closed' }));
    expect(onChange).toHaveBeenLastCalledWith(['open', 'closed']);
    await userEvent.click(screen.getByRole('checkbox', { name: 'Open' }));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });
});

describe('SwitchRow and Checkbox', () => {
  it('a switch is named by its label, described, and flips', async () => {
    const onValueChange = vi.fn();
    render(
      <SwitchRow
        label="Visitor alerts"
        description="A notification when someone is at the gate."
        value={false}
        onValueChange={onValueChange}
        testID="alerts"
      />,
    );
    const toggle = screen.getByRole('switch', { name: 'Visitor alerts' });
    expect(toggle).not.toBeChecked();
    expect(toggle).toHaveAccessibleDescription('A notification when someone is at the gate.');
    expect(screen.getByTestId('alerts')).toHaveClass('min-h-12');
    await userEvent.click(screen.getByText('Visitor alerts'));
    expect(onValueChange).toHaveBeenCalledWith(true);
  });

  it('a checkbox is named by its label and toggles', async () => {
    const onValueChange = vi.fn();
    render(<Checkbox label="I agree to the society rules" value onValueChange={onValueChange} />);
    const box = screen.getByRole('checkbox', { name: 'I agree to the society rules' });
    expect(box).toBeChecked();
    await userEvent.click(box);
    expect(onValueChange).toHaveBeenCalledWith(false);
  });
});

describe('DateField', () => {
  // The browser's own picker, as Select uses the browser's own dropdown: a 50+
  // reader has met it before, and it works with their accessibility settings.
  it.each([
    ['date', 'date'],
    ['time', 'time'],
    ['datetime', 'datetime-local'],
    ['month', 'month'],
  ] as const)("mode %s is the browser's %s picker, named by its label", (mode, type) => {
    render(<DateField label="Arrives" mode={mode} value="" onChangeText={vi.fn()} />);
    const input = screen.getByLabelText('Arrives');
    expect(input).toHaveAttribute('type', type);
    expect(screen.getByText('Arrives').tagName).toBe('LABEL');
  });

  it("is a date by default, and keeps the browser's value as it is", () => {
    const onChangeText = vi.fn();
    render(<DateField label="Visit date" value="2026-12-07" onChangeText={onChangeText} />);
    const input = screen.getByLabelText('Visit date');
    expect(input).toHaveAttribute('type', 'date');
    expect(input).toHaveValue('2026-12-07');
    fireEvent.change(input, { target: { value: '2026-12-25' } });
    expect(onChangeText).toHaveBeenLastCalledWith('2026-12-25');
  });

  it('passes the earliest and latest it allows to the picker', () => {
    render(
      <DateField
        label="Leave from"
        value=""
        onChangeText={vi.fn()}
        min="2026-12-07"
        max="2027-01-31"
      />,
    );
    const input = screen.getByLabelText('Leave from');
    expect(input).toHaveAttribute('min', '2026-12-07');
    expect(input).toHaveAttribute('max', '2027-01-31');
  });

  it('a hint describes it; an error replaces the hint, marks it invalid and is announced', () => {
    const { rerender } = render(
      <DateField label="Arrives" value="" onChangeText={vi.fn()} hint="Optional." />,
    );
    const input = screen.getByLabelText('Arrives');
    expect(input).toHaveAccessibleDescription('Optional.');
    expect(input).not.toHaveAttribute('aria-invalid');
    rerender(
      <DateField
        label="Arrives"
        value=""
        onChangeText={vi.fn()}
        hint="Optional."
        error="Choose a time after now."
      />,
    );
    expect(input).toHaveAccessibleDescription('Choose a time after now.');
    expect(input).toHaveAttribute('aria-invalid', 'true');
  });

  it('keeps a 48px target and can be turned off', () => {
    render(<DateField label="Arrives" value="" onChangeText={vi.fn()} disabled testID="when" />);
    expect(screen.getByTestId('when-box')).toHaveClass('min-h-12');
    expect(screen.getByLabelText('Arrives')).toBeDisabled();
  });
});
