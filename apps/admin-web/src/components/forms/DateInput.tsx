'use client';

import { useId } from 'react';

type Props = {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  /** `date` (YYYY-MM-DD) or `datetime-local` (YYYY-MM-DDTHH:mm). */
  type?: 'date' | 'datetime-local';
  /** The latest date that can be picked, in the same format as `value`. */
  max?: string;
};

/**
 * The browser's own date picker, labelled and styled as a ui-web field.
 * ui-web has no date field yet; this is the one place admin-web draws one,
 * shared by the notices and residents forms.
 */
export function DateInput({ label, hint, value, onChange, type = 'date', max }: Props) {
  const id = useId();
  const hintId = `${id}hint`;
  return (
    <div className="flex flex-col">
      <label htmlFor={id} className="mb-1.5 text-label text-foreground">
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        max={max}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={hint ? hintId : undefined}
        className="min-h-12 rounded-control border border-input bg-card px-4 text-body text-foreground outline-none transition duration-fast ease-out-marzi focus:border-ring focus:ring-2 focus:ring-ring"
      />
      {hint ? (
        <p id={hintId} className="mt-1.5 text-caption text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
