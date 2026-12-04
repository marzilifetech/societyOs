'use client';

import type { ButtonHTMLAttributes, MouseEvent, ReactNode, Ref } from 'react';

import type { IconButtonProps as ContractIconButtonProps, Tone } from '@marzi/ui-core';

import { cn } from './cn';

/** Unfilled unless primary, as on native: the glyph sits on the surface behind it. */
const ICON_TONE: Record<Tone, string> = {
  primary: 'bg-primary text-primary-foreground hover:bg-emphasis',
  secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/90',
  outline: 'border-2 border-border-strong text-foreground hover:bg-muted',
  inverse: 'bg-background text-primary-ink hover:bg-band',
  platform: 'bg-platform text-platform-foreground hover:bg-platform/90',
  destructive: 'text-tone-danger-ink hover:bg-tone-danger',
  ghost: 'text-foreground hover:bg-muted',
};

type NativeButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'children' | 'className' | 'disabled' | 'type' | 'color'
>;

export type IconButtonProps = NativeButtonProps &
  ContractIconButtonProps & {
    ref?: Ref<HTMLButtonElement>;
  };

/**
 * An icon-only button. The name is required by the contract — an icon alone
 * says nothing to a screen reader — and the glyph is hidden from it. The
 * target is 48px (56px large) however small the glyph.
 */
export function IconButton({
  icon,
  onPress,
  onClick,
  accessibilityLabel,
  tone = 'ghost',
  size = 'md',
  disabled = false,
  testID,
  className,
  ref,
  ...rest
}: IconButtonProps) {
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    onClick?.(event);
    if (!event.defaultPrevented) onPress();
  };

  return (
    <button
      ref={ref}
      type="button"
      disabled={disabled}
      aria-label={accessibilityLabel}
      data-testid={testID}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full transition duration-fast ease-out-marzi motion-safe:active:scale-press',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        'disabled:cursor-not-allowed disabled:opacity-40',
        size === 'lg' ? 'size-14 [&_svg]:size-7' : 'size-12',
        size === 'sm' ? '[&_svg]:size-5' : null,
        size === 'md' ? '[&_svg]:size-6' : null,
        ICON_TONE[tone],
        className,
      )}
      onClick={handleClick}
      {...rest}
    >
      {/* The contract types the glyph as `unknown` (an Ionicons name on native); on the web it is a node. */}
      <span aria-hidden="true" className="inline-flex">
        {icon as ReactNode}
      </span>
    </button>
  );
}
