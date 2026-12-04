/**
 * Type-level rules of the contracts. ts-jest type-checks this file, so each
 * `@ts-expect-error` FAILS the suite if the contract stops rejecting that case.
 */

import type {
  IconButtonProps,
  SegmentedControlProps,
  TextFieldProps,
  TextProps,
  Tone,
} from './contract';

it('requires an accessible name on an icon-only button', () => {
  // @ts-expect-error — no accessibilityLabel: invisible to a screen reader
  const bad: IconButtonProps = { icon: 'close', onPress: () => undefined };
  const good: IconButtonProps = {
    icon: 'close',
    onPress: () => undefined,
    accessibilityLabel: 'Close',
  };
  expect([bad, good]).toHaveLength(2);
});

it('requires a visible label on every text field (a placeholder is not a label)', () => {
  // @ts-expect-error — no label
  const bad: TextFieldProps = { value: '', onChangeText: () => undefined, placeholder: 'Phone' };
  const good: TextFieldProps = { label: 'Mobile number', value: '', onChangeText: () => undefined };
  expect([bad, good]).toHaveLength(2);
});

it('only lets a segmented control change to one of its own options', () => {
  const props: SegmentedControlProps<'today' | 'week'> = {
    options: [
      { value: 'today', label: 'Today' },
      { value: 'week', label: 'This week' },
    ],
    value: 'today',
    onChange: () => undefined,
    accessibilityLabel: 'Period',
  };
  // @ts-expect-error — not an option
  props.value = 'month';
  expect(props.options).toHaveLength(2);
});

it('names visual intent with tones, including inverse for maroon bands', () => {
  const tones: Tone[] = [
    'primary',
    'secondary',
    'outline',
    'inverse',
    'platform',
    'destructive',
    'ghost',
  ];
  // @ts-expect-error — a colour is not a tone
  const bad: Tone = 'maroon';
  const text: TextProps = { children: 'Hello', variant: 'title2', tone: 'muted' };
  expect([tones, bad, text]).toBeTruthy();
});
