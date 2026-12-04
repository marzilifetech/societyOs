'use client';

import { Slot } from '@radix-ui/react-slot';
import type { ButtonHTMLAttributes, MouseEvent, ReactNode, Ref } from 'react';

import type { ButtonProps as ContractButtonProps, Size, Tone } from '@marzi/ui-core';

import { cn } from './cn';
import { SpinnerGlyph } from './Spinner';

/** Each tone's colours. Hover deepens to the website's rose on the primary pill. */
export const BUTTON_TONE: Record<Tone, string> = {
  primary: 'bg-primary text-primary-foreground shadow-cta hover:bg-emphasis',
  secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/90',
  outline: 'border-2 border-primary-ink bg-transparent text-primary-ink hover:bg-primary/5',
  // The website's ivory pill with a maroon label, for a maroon band.
  inverse: 'bg-background text-primary-ink shadow-cta hover:bg-band',
  // Platform actions in the admin console (delete a society): black, not brand.
  platform: 'bg-platform text-platform-foreground hover:bg-platform/90',
  destructive: 'bg-destructive text-destructive-foreground shadow-cta hover:bg-destructive/90',
  ghost: 'bg-transparent text-primary-ink hover:bg-primary/5',
};

/** Size changes padding and type, never the target: 48px, or 56px when large. */
const BUTTON_SIZE: Record<Size, string> = {
  sm: 'min-h-12 px-4 text-caption font-bold',
  md: 'min-h-12 px-6 text-label',
  lg: 'min-h-14 px-8 text-label',
};

const BUTTON_BASE =
  'relative inline-flex select-none items-center justify-center gap-2 rounded-pill text-center ' +
  'transition duration-fast ease-out-marzi motion-safe:active:scale-press ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ' +
  'disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none ' +
  'aria-disabled:cursor-not-allowed aria-disabled:opacity-60';

/** The button look, for an element that has to be something else. */
export function buttonClasses({
  tone = 'primary',
  size = 'md',
  fullWidth = false,
}: {
  tone?: Tone;
  size?: Size;
  fullWidth?: boolean;
} = {}): string {
  return cn(BUTTON_BASE, BUTTON_TONE[tone], BUTTON_SIZE[size], fullWidth && 'w-full');
}

type NativeButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'children' | 'className' | 'disabled' | 'type' | 'color'
>;

export type ButtonProps = NativeButtonProps &
  Omit<ContractButtonProps, 'onPress'> & {
    /** Optional only for a submit button, whose job the form does. */
    onPress?: () => void;
    /** `button` unless it submits: a button inside a form must not submit by accident. */
    type?: 'button' | 'submit' | 'reset';
    fullWidth?: boolean;
    /** A glyph beside the label; hidden from screen readers. */
    icon?: ReactNode;
    iconPosition?: 'leading' | 'trailing';
    /**
     * Give the single child (a Next `<Link>`, an `<a>`) the button's look and
     * nothing else — for navigation that looks like an action. `loading` and
     * `icon` belong to real buttons and are ignored.
     */
    asChild?: boolean;
    ref?: Ref<HTMLButtonElement>;
  };

/**
 * The one button: a bold pill, as on the website.
 *
 * While `loading` it is busy and refuses presses and submits, but stays
 * enabled and focused — `disabled` would throw a keyboard user's focus back
 * to the top of the page mid-save. Extra props (aria-*, data-state, onClick)
 * reach the element, so a Radix trigger can wrap it.
 */
export function Button({
  children,
  onPress,
  onClick,
  tone = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  fullWidth = false,
  icon,
  iconPosition = 'leading',
  asChild = false,
  type = 'button',
  accessibilityLabel,
  testID,
  className,
  ref,
  ...rest
}: ButtonProps) {
  const classes = cn(buttonClasses({ tone, size, fullWidth }), className);

  if (asChild) {
    return (
      <Slot data-testid={testID} aria-label={accessibilityLabel} className={classes} {...rest}>
        {children}
      </Slot>
    );
  }

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (loading) {
      // Also stops a submit button submitting a second time.
      event.preventDefault();
      return;
    }
    onClick?.(event);
    if (!event.defaultPrevented) onPress?.();
  };

  const glyph = icon ? (
    <span aria-hidden="true" className="inline-flex [&_svg]:size-5">
      {icon}
    </span>
  ) : null;

  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled}
      aria-disabled={loading || undefined}
      aria-busy={loading || undefined}
      aria-label={accessibilityLabel}
      data-testid={testID}
      className={classes}
      onClick={handleClick}
      {...rest}
    >
      {loading ? <SpinnerGlyph className="absolute" /> : null}
      <span className={cn('inline-flex items-center gap-2', loading && 'opacity-0')}>
        {iconPosition === 'leading' ? glyph : null}
        {children}
        {iconPosition === 'trailing' ? glyph : null}
      </span>
    </button>
  );
}
