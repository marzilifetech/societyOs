import type { SkeletonProps } from '@marzi/ui-core';

import { cn } from './cn';

/**
 * A placeholder shaped like the content that is coming. Pulses gently (and
 * stops under reduced motion — tokens.css), and is hidden from screen readers:
 * the surrounding AsyncState announces "Loading" once.
 */
export function Skeleton({
  width = '100%',
  height = 16,
  radius,
  testID,
  className,
}: SkeletonProps) {
  return (
    <span
      aria-hidden="true"
      data-testid={testID}
      className={cn(
        'block animate-pulse bg-skeleton',
        radius === undefined && 'rounded-control',
        className,
      )}
      style={{ width, height, borderRadius: radius }}
    />
  );
}
