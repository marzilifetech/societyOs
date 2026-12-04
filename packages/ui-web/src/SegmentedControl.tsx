'use client';

import { useId } from 'react';

import type { SegmentedControlProps } from '@marzi/ui-core';

import { cn } from './cn';

/**
 * The website's segmented control: a white pill track with a hairline border;
 * the selected option is a maroon pill.
 *
 * Real radio inputs underneath, so the browser handles the arrow keys and a
 * screen reader says "This week, radio button, 2 of 3". Each option keeps the
 * 48px target.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  testID,
  className,
}: SegmentedControlProps<T>) {
  const name = useId();
  return (
    <div
      role="radiogroup"
      aria-label={accessibilityLabel}
      data-testid={testID}
      className={cn(
        'flex w-full rounded-pill border border-card-border bg-card p-1 shadow-card',
        className,
      )}
    >
      {options.map((o) => (
        <label key={o.value} className="relative flex min-h-12 flex-1 cursor-pointer">
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={o.value === value}
            onChange={() => onChange(o.value)}
            className="peer sr-only"
          />
          <span
            className={cn(
              'flex w-full items-center justify-center rounded-pill px-3 text-center text-label text-foreground',
              'transition duration-fast ease-out-marzi',
              'peer-checked:bg-primary peer-checked:text-primary-foreground',
              'peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-card',
            )}
          >
            {o.label}
          </span>
        </label>
      ))}
    </div>
  );
}
