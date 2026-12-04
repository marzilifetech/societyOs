import type { CardPadding, CardProps as ContractCardProps, StatusTone } from '@marzi/ui-core';

import { cn } from './cn';

const PADDING: Record<CardPadding, string> = {
  none: 'p-0',
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-6',
};

const TINT: Record<StatusTone, string> = {
  info: 'bg-tone-info border-tone-info-border',
  progress: 'bg-tone-progress border-tone-progress-border',
  success: 'bg-tone-success border-tone-success-border',
  warning: 'bg-tone-warning border-tone-warning-border',
  danger: 'bg-tone-danger border-tone-danger-border',
  neutral: 'bg-tone-neutral border-tone-neutral-border',
};

export type CardProps = ContractCardProps & {
  id?: string;
};

/**
 * The website's card: white, rounded-2xl, a faint maroon border and a soft
 * shadow that deepens on hover. `flat` drops the shadow; `tinted` takes a
 * status tone's surface.
 *
 * With `onPress` the whole card is ONE button, named by `accessibilityLabel`
 * when its text does not say what it does. It must not then hold another
 * control: a button inside a button is invalid and unreachable.
 */
export function Card({
  children,
  padding = 'md',
  variant = 'elevated',
  tint = 'neutral',
  onPress,
  accessibilityLabel,
  id,
  testID,
  className,
}: CardProps) {
  const classes = cn(
    'block rounded-card border text-card-foreground',
    variant === 'tinted' ? TINT[tint] : 'border-card-border bg-card',
    variant === 'elevated' && 'shadow-card',
    PADDING[padding],
    className,
  );

  if (!onPress) {
    return (
      <div id={id} data-testid={testID} className={classes}>
        {children}
      </div>
    );
  }

  return (
    <button
      id={id}
      type="button"
      aria-label={accessibilityLabel}
      data-testid={testID}
      onClick={onPress}
      className={cn(
        classes,
        'w-full text-left transition duration-fast ease-out-marzi',
        'hover:shadow-card-raised motion-safe:hover:scale-hover motion-safe:active:scale-press',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
      )}
    >
      {children}
    </button>
  );
}
