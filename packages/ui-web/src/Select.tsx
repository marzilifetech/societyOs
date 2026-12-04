'use client';

import { ChevronDown } from 'lucide-react';
import { useId } from 'react';

import type { SelectProps as ContractSelectProps } from '@marzi/ui-core';

import { cn } from './cn';
import { describedBy, FieldMessage, fieldEdge } from './FieldMessage';

export type SelectProps<T extends string> = ContractSelectProps<T> & {
  required?: boolean;
  name?: string;
  id?: string;
};

/**
 * One choice from a list, in the browser's own picker: on a phone (the /care
 * portal) that is the system wheel or sheet a reader already knows, with their
 * text size; on a desktop, the familiar dropdown with type-to-find.
 */
export function Select<T extends string>({
  label,
  value,
  onChange,
  options,
  placeholder = 'Choose one',
  hint,
  error,
  disabled = false,
  required,
  name,
  id,
  testID,
  className,
}: SelectProps<T>) {
  const auto = useId();
  const controlId = id ?? `${auto}control`;
  const hintId = `${auto}hint`;
  const errorId = `${auto}error`;

  return (
    <div data-testid={testID} className={cn('flex flex-col', disabled && 'opacity-50', className)}>
      <label htmlFor={controlId} className="mb-1.5 text-label text-foreground">
        {label}
      </label>
      <div className="relative">
        <select
          id={controlId}
          name={name}
          value={value ?? ''}
          // The browser only offers this list's own values.
          onChange={(e) => onChange(e.target.value as T)}
          disabled={disabled}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy([error ? errorId : hint && hintId])}
          className={cn(
            'min-h-12 w-full cursor-pointer appearance-none rounded-control bg-card py-2.5 pl-4 pr-12 text-body text-foreground',
            'transition duration-fast ease-out-marzi focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed',
            fieldEdge(error),
          )}
        >
          {value === null ? (
            <option value="" disabled>
              {placeholder}
            </option>
          ) : null}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute right-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
        />
      </div>
      <FieldMessage errorId={errorId} hintId={hintId} error={error} hint={hint} testID={testID} />
    </div>
  );
}
