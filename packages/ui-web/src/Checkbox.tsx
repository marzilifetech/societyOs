'use client';

import { useId } from 'react';

import type { CheckboxProps } from '@marzi/ui-core';

import { cn } from './cn';

/**
 * A yes/no that belongs to a form (agree to the rules), as the browser's own
 * checkbox in the brand colour — large, and with the whole row as its target.
 * A setting that applies at once is a SwitchRow.
 */
export function Checkbox({
  label,
  description,
  value,
  onValueChange,
  disabled = false,
  testID,
  className,
}: CheckboxProps) {
  const id = useId();
  const labelId = `${id}label`;
  const descriptionId = `${id}description`;

  return (
    <label
      data-testid={testID}
      className={cn(
        'flex min-h-12 cursor-pointer items-start gap-3 py-2.5',
        disabled && 'cursor-not-allowed opacity-50',
        className,
      )}
    >
      <input
        type="checkbox"
        checked={value}
        onChange={(e) => onValueChange(e.target.checked)}
        disabled={disabled}
        aria-labelledby={labelId}
        aria-describedby={description ? descriptionId : undefined}
        className="mt-0.5 size-6 shrink-0 cursor-pointer accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      />
      <span className="flex flex-col gap-0.5">
        <span id={labelId} className="text-body text-foreground">
          {label}
        </span>
        {description ? (
          <span id={descriptionId} className="text-caption text-muted-foreground">
            {description}
          </span>
        ) : null}
      </span>
    </label>
  );
}
