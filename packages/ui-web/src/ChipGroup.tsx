'use client';

import { Check } from 'lucide-react';
import { useId } from 'react';

import type { ChipGroupProps } from '@marzi/ui-core';

import { cn } from './cn';

/**
 * Filter chips. One choice: radios; several: checkboxes — real inputs, so a
 * screen reader says what pressing one does. A selected chip is maroon AND
 * carries a tick, so colour is never the only signal.
 */
export function ChipGroup<T extends string>({
  options,
  value,
  onChange,
  multiple = false,
  accessibilityLabel,
  testID,
  className,
}: ChipGroupProps<T>) {
  const name = useId();
  const toggle = (v: T) => {
    if (!multiple) onChange([v]);
    else onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  };

  return (
    <div
      role={multiple ? 'group' : 'radiogroup'}
      aria-label={accessibilityLabel}
      data-testid={testID}
      className={cn('flex flex-wrap gap-2', className)}
    >
      {options.map((o) => {
        const selected = value.includes(o.value);
        return (
          <label key={o.value} className="relative inline-flex cursor-pointer">
            <input
              type={multiple ? 'checkbox' : 'radio'}
              name={name}
              value={o.value}
              checked={selected}
              onChange={() => toggle(o.value)}
              className="peer sr-only"
            />
            <span
              className={cn(
                'inline-flex min-h-12 items-center gap-2 rounded-pill border-2 border-border-strong bg-card px-4 text-label text-foreground',
                'transition duration-fast ease-out-marzi',
                'peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground',
                'peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background',
              )}
            >
              {selected ? <Check aria-hidden="true" className="size-4" /> : null}
              {o.label}
            </span>
          </label>
        );
      })}
    </div>
  );
}
