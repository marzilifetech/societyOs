'use client';

import { useId } from 'react';

import { cn } from './cn';
import { describedBy, FieldMessage, fieldEdge } from './FieldMessage';

const INPUT_TYPE = {
  date: 'date',
  time: 'time',
  datetime: 'datetime-local',
  month: 'month',
} as const;

export type DateFieldProps = {
  /** Always visible above the control. */
  label: string;
  /**
   * The browser's own value, kept as it is: `YYYY-MM-DD` (date), `HH:MM`
   * (time), `YYYY-MM` (month) or `YYYY-MM-DDTHH:MM` in the reader's own zone
   * (datetime); `''` when empty. Convert a datetime with `fromDateTimeLocalValue` before
   * sending it, or the server reads the wall-clock time in its own zone.
   */
  value: string;
  onChangeText: (value: string) => void;
  mode?: keyof typeof INPUT_TYPE;
  /** Earliest and latest the picker offers, in the same format as `value`. */
  min?: string;
  max?: string;
  hint?: string;
  /** Shown under the control, announced, and its edge turns destructive. */
  error?: string;
  disabled?: boolean;
  required?: boolean;
  name?: string;
  id?: string;
  testID?: string;
  className?: string;
};

/**
 * A labelled date, time, month, or date-and-time. It is the browser's own picker,
 * as Select is the browser's own dropdown: a 50+ reader has met it before,
 * and it works with their accessibility settings and keyboard. The edge,
 * label, hint and error are TextField's, so a form reads as one piece.
 */
export function DateField({
  label,
  value,
  onChangeText,
  mode = 'date',
  min,
  max,
  hint,
  error,
  disabled = false,
  required,
  name,
  id,
  testID,
  className,
}: DateFieldProps) {
  const auto = useId();
  const controlId = id ?? `${auto}control`;
  const hintId = `${auto}hint`;
  const errorId = `${auto}error`;

  return (
    <div data-testid={testID} className={cn('flex flex-col', disabled && 'opacity-50', className)}>
      <label htmlFor={controlId} className="mb-1.5 text-label text-foreground">
        {label}
      </label>
      <div
        data-testid={testID ? `${testID}-box` : undefined}
        className={cn(
          'flex min-h-12 items-center rounded-control bg-card px-4 transition duration-fast ease-out-marzi',
          'focus-within:border-ring focus-within:ring-2 focus-within:ring-ring',
          fieldEdge(error),
        )}
      >
        <input
          id={controlId}
          name={name}
          type={INPUT_TYPE[mode]}
          value={value}
          min={min}
          max={max}
          disabled={disabled}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy([error ? errorId : hint && hintId])}
          onChange={(e) => onChangeText(e.target.value)}
          className="min-w-0 flex-1 bg-transparent py-2.5 text-body text-foreground outline-none focus:shadow-none disabled:cursor-not-allowed"
        />
      </div>
      <FieldMessage errorId={errorId} hintId={hintId} error={error} hint={hint} testID={testID} />
    </div>
  );
}
