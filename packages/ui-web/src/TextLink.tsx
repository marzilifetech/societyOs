'use client';

import { Slot, Slottable } from '@radix-ui/react-slot';
import type { ReactNode, Ref } from 'react';

import type { TextLinkProps as ContractTextLinkProps } from '@marzi/ui-core';

import { cn } from './cn';

export type TextLinkProps = Omit<ContractTextLinkProps, 'onPress'> & {
  /** Where it goes. Without one, it is a button that looks like a link. */
  href?: string;
  onPress?: () => void;
  /** Another site: opens in a new tab, safely, and says so to a screen reader. */
  external?: boolean;
  /** Give the single child (a Next `<Link>`) the link's look. */
  asChild?: boolean;
  ref?: Ref<HTMLAnchorElement & HTMLButtonElement>;
};

const LINK =
  'group inline-flex items-center gap-1 rounded-control font-bold text-link underline-offset-4 ' +
  'transition duration-fast ease-out-marzi hover:text-link-hover hover:underline ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';

function Chevron() {
  return (
    <span
      aria-hidden="true"
      className="inline-block transition-transform duration-fast ease-out-marzi motion-safe:group-hover:translate-x-1"
    >
      →
    </span>
  );
}

/**
 * Text that goes somewhere: the website's bold maroon link, with its
 * "Explore →" chevron when `chevron` is set.
 *
 * A link without a destination cannot be reached by keyboard and is announced
 * as nothing useful, so `onPress` without `href` renders a real button.
 */
export function TextLink({
  children,
  href,
  onPress,
  chevron = false,
  external = false,
  asChild = false,
  testID,
  className,
  ref,
}: TextLinkProps) {
  const classes = cn(LINK, className);
  const extras: ReactNode[] = [
    external ? (
      <span key="external" className="sr-only">
        {' '}
        (opens in a new tab)
      </span>
    ) : null,
    chevron ? <Chevron key="chevron" /> : null,
  ];

  if (asChild) {
    // Slot's children directly, the child marked Slottable: wrapped in a
    // Fragment, Slot merged the classes onto the Fragment and the link came
    // out unstyled, with the chevron outside it.
    return (
      <Slot ref={ref} data-testid={testID} className={classes} onClick={onPress}>
        <Slottable>{children}</Slottable>
        {extras}
      </Slot>
    );
  }

  const content: ReactNode = (
    <>
      {children}
      {extras}
    </>
  );

  if (href === undefined) {
    return (
      <button ref={ref} type="button" data-testid={testID} className={classes} onClick={onPress}>
        {content}
      </button>
    );
  }

  return (
    <a
      ref={ref}
      href={href}
      data-testid={testID}
      className={classes}
      onClick={onPress}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : null)}
    >
      {content}
    </a>
  );
}
