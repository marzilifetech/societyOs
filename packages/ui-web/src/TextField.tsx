'use client';

import { useId, type ChangeEvent } from 'react';

import type { TextFieldProps as ContractTextFieldProps } from '@marzi/ui-core';

import { cn } from './cn';
import { describedBy, FieldMessage, fieldEdge } from './FieldMessage';

/** The contract's keyboard names, as the browser's input type and keyboard hint. */
const KEYBOARD = {
  default: { type: 'text', inputMode: undefined },
  'number-pad': { type: 'text', inputMode: 'numeric' },
  'phone-pad': { type: 'tel', inputMode: 'tel' },
  'email-address': { type: 'email', inputMode: 'email' },
} as const;

export type TextFieldProps = ContractTextFieldProps & {
  /** Several lines: a notice, a message. */
  multiline?: boolean;
  rows?: number;
  required?: boolean;
  name?: string;
  id?: string;
};

// The box shows focus (focus-within), so the control inside draws none —
// including a halo an app's global `input:focus` rule would add, which drew
// a second ring inside the first in admin-web.
const CONTROL =
  'min-w-0 flex-1 bg-transparent py-2.5 text-body text-foreground outline-none focus:shadow-none placeholder:text-muted-foreground disabled:cursor-not-allowed';

/**
 * A labelled text field. The label is always visible above the field (a
 * placeholder vanishes as soon as you type) and names it. A prefix ("+91"),
 * the hint and the error describe it; an error also marks it invalid and is
 * announced. Text is 16px at least, so phones do not zoom the page on focus.
 */
export function TextField({
  label,
  value,
  onChangeText,
  onFocus,
  onBlur,
  hint,
  error,
  prefix,
  placeholder,
  keyboardType = 'default',
  secureTextEntry = false,
  autoComplete,
  maxLength,
  disabled = false,
  multiline = false,
  rows = 4,
  required,
  name,
  id,
  testID,
  className,
}: TextFieldProps) {
  const auto = useId();
  const controlId = id ?? `${auto}control`;
  const prefixId = `${auto}prefix`;
  const hintId = `${auto}hint`;
  const errorId = `${auto}error`;
  const description = describedBy([prefix && prefixId, error ? errorId : hint && hintId]);
  const onChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    onChangeText(e.target.value);

  const shared = {
    id: controlId,
    name,
    value,
    onChange,
    onFocus,
    onBlur,
    placeholder,
    maxLength,
    disabled,
    required,
    autoComplete,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': description,
  };
  const keyboard = KEYBOARD[keyboardType];

  return (
    <div data-testid={testID} className={cn('flex flex-col', disabled && 'opacity-50', className)}>
      <label htmlFor={controlId} className="mb-1.5 text-label text-foreground">
        {label}
      </label>
      <div
        data-testid={testID ? `${testID}-box` : undefined}
        className={cn(
          'flex min-h-12 items-center gap-2 rounded-control bg-card px-4 transition duration-fast ease-out-marzi',
          'focus-within:border-ring focus-within:ring-2 focus-within:ring-ring',
          fieldEdge(error),
        )}
      >
        {prefix ? (
          <span id={prefixId} className="text-bodyStrong text-muted-foreground">
            {prefix}
          </span>
        ) : null}
        {multiline ? (
          <textarea {...shared} rows={rows} className={cn(CONTROL, 'resize-y')} />
        ) : (
          <input
            {...shared}
            type={secureTextEntry ? 'password' : keyboard.type}
            inputMode={keyboard.inputMode}
            className={CONTROL}
          />
        )}
      </div>
      <FieldMessage errorId={errorId} hintId={hintId} error={error} hint={hint} testID={testID} />
    </div>
  );
}
