'use client';

import { useId } from 'react';

import type { SwitchRowProps } from '@marzi/ui-core';

import { cn } from './cn';

/**
 * A setting that applies at once: visible label and description, and a switch
 * named by the label alone (the description is its description). The whole
 * row toggles it. The thumb's position, not only its colour, shows the state.
 */
export function SwitchRow({
  label,
  description,
  value,
  onValueChange,
  disabled = false,
  testID,
  className,
}: SwitchRowProps) {
  const id = useId();
  const labelId = `${id}label`;
  const descriptionId = `${id}description`;

  return (
    <label
      data-testid={testID}
      className={cn(
        'flex min-h-12 cursor-pointer items-center justify-between gap-4 py-2',
        disabled && 'cursor-not-allowed opacity-50',
        className,
      )}
    >
      <span className="flex min-w-0 flex-col gap-0.5">
        <span id={labelId} className="text-bodyStrong text-foreground">
          {label}
        </span>
        {description ? (
          <span id={descriptionId} className="text-caption text-muted-foreground">
            {description}
          </span>
        ) : null}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={value}
        onChange={(e) => onValueChange(e.target.checked)}
        disabled={disabled}
        aria-labelledby={labelId}
        aria-describedby={description ? descriptionId : undefined}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={cn(
          'relative inline-flex h-8 w-14 shrink-0 items-center rounded-pill bg-border-strong',
          'transition duration-fast ease-out-marzi peer-checked:bg-primary',
          'peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background',
          'after:absolute after:left-1 after:size-6 after:rounded-full after:bg-card after:shadow-card',
          'after:transition after:duration-fast after:ease-out-marzi peer-checked:after:translate-x-6',
        )}
      />
    </label>
  );
}
