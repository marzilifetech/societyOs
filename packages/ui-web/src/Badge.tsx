import type { BadgeProps, StatusChipProps, StatusTone } from '@marzi/ui-core';

import { cn } from './cn';

const TONE: Record<StatusTone, string> = {
  info: 'bg-tone-info text-tone-info-ink border-tone-info-border',
  progress: 'bg-tone-progress text-tone-progress-ink border-tone-progress-border',
  success: 'bg-tone-success text-tone-success-ink border-tone-success-border',
  warning: 'bg-tone-warning text-tone-warning-ink border-tone-warning-border',
  danger: 'bg-tone-danger text-tone-danger-ink border-tone-danger-border',
  neutral: 'bg-tone-neutral text-tone-neutral-ink border-tone-neutral-border',
};

const PILL =
  'inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-badge border px-2.5 py-1';

/** A small pill label. `onMedia`: the website's solid maroon pill over a photo. */
export function Badge({
  children,
  tone = 'primary',
  onMedia = false,
  testID,
  className,
}: BadgeProps) {
  const solid = onMedia || tone === 'primary';
  return (
    <span
      data-testid={testID}
      className={cn(
        PILL,
        'text-overline uppercase',
        solid ? 'rounded-pill border-primary bg-primary text-primary-foreground' : TONE[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/**
 * A status, in its tone AND in words — resolve both with ui-core's
 * `statusToTone` / `statusLabel`. Colour alone is never the message.
 */
export function StatusChip({ children, tone, testID, className }: StatusChipProps) {
  return (
    <span
      data-testid={testID}
      className={cn(PILL, 'text-caption font-semibold', TONE[tone], className)}
    >
      <span aria-hidden="true" className="size-2 rounded-full bg-current" />
      {children}
    </span>
  );
}
