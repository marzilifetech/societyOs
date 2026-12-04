/**
 * Type-level rules of the contracts. The typecheck gate (`tsc --noEmit`, which
 * includes this file) is what enforces them: each `@ts-expect-error` fails it
 * if the contract stops rejecting that case, and each assignment fails it if
 * the contract stops accepting one. ts-jest runs with isolatedModules and does
 * NOT type-check — the `it` blocks only keep the cases readable.
 */

import type { Ref } from 'react';

import type {
  ButtonProps,
  CheckboxProps,
  ComponentContract,
  IconButtonProps,
  SelectProps,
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

it('lets each renderer type its ref to its own element', () => {
  // ui-web's Button takes a ref to an HTMLButtonElement (Radix triggers need
  // it); ui-native's would take a host component. The contract makes no claim
  // about the instance, so both conform.
  const WebButton = (props: ButtonProps & { ref?: Ref<HTMLButtonElement> }): unknown => props;
  const conforms: ComponentContract<ButtonProps> = WebButton;
  expect(conforms).toBe(WebButton);
});

it('requires a visible label on a select and a checkbox, and keeps a select to its options', () => {
  const options = [
    { value: 'a', label: 'Tower A' },
    { value: 'b', label: 'Tower B' },
  ] as const;
  // @ts-expect-error — no label
  const unlabelled: SelectProps<'a' | 'b'> = {
    value: 'a',
    onChange: () => undefined,
    options: [...options],
  };
  const select: SelectProps<'a' | 'b'> = {
    label: 'Tower',
    value: null,
    onChange: () => undefined,
    options: [...options],
  };
  // @ts-expect-error — not an option
  select.value = 'c';
  // @ts-expect-error — no label
  const box: CheckboxProps = { value: true, onValueChange: () => undefined };
  expect([unlabelled, select, box]).toHaveLength(3);
});
