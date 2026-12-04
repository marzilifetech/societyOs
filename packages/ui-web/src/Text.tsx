import type { CSSProperties } from 'react';

import type { TextProps as ContractTextProps, TextTone, TextVariant } from '@marzi/ui-core';

import { cn } from './cn';

/** Each text role, as its token class. A screen names a role, never a size. */
export const TEXT_VARIANT: Record<TextVariant, string> = {
  display: 'text-display',
  title1: 'text-title-1',
  title2: 'text-title-2',
  title3: 'text-title-3',
  headline: 'text-headline',
  body: 'text-body',
  bodyStrong: 'text-bodyStrong',
  label: 'text-label',
  caption: 'text-caption',
  overline: 'text-overline uppercase',
  // Digits of equal width, so amounts line up in a column.
  numeric: 'text-numeric tabular-nums',
};

export const TEXT_TONE: Record<TextTone, string> = {
  default: 'text-foreground',
  muted: 'text-muted-foreground',
  primary: 'text-primary-ink',
  emphasis: 'text-emphasis',
  inverse: 'text-primary-foreground',
  link: 'text-link',
  // Status inks, which the token contrast matrix checks on cards and canvas.
  destructive: 'text-tone-danger-ink',
  success: 'text-tone-success-ink',
};

/** Tailwind needs whole class names in the source; beyond six, a style does it. */
const LINE_CLAMP: Record<number, string> = {
  1: 'line-clamp-1',
  2: 'line-clamp-2',
  3: 'line-clamp-3',
  4: 'line-clamp-4',
  5: 'line-clamp-5',
  6: 'line-clamp-6',
};

type TextElement = 'p' | 'span' | 'div' | 'label' | 'strong' | 'em' | 'small' | 'li' | 'dt' | 'dd';

export type TextProps = ContractTextProps & {
  /** The element. A paragraph unless the text sits inside a line of others. */
  as?: TextElement;
  id?: string;
  /** With `as="label"`: the id of the control it names. */
  htmlFor?: string;
};

/**
 * Text in a role from the tokens.
 *
 * Without a `tone` it takes the colour around it, so text on a maroon band is
 * the band's foreground rather than near-black. `numberOfLines` clamps what is
 * SHOWN; all of the text stays in the page for a screen reader and for
 * find-in-page.
 */
export function Text({
  children,
  variant,
  tone,
  numberOfLines,
  as: Element = 'p',
  id,
  htmlFor,
  testID,
  className,
}: TextProps) {
  const clamp = numberOfLines ? LINE_CLAMP[numberOfLines] : undefined;
  const clampStyle: CSSProperties | undefined =
    numberOfLines && !clamp
      ? {
          display: '-webkit-box',
          WebkitBoxOrient: 'vertical',
          WebkitLineClamp: numberOfLines,
          overflow: 'hidden',
        }
      : undefined;

  return (
    <Element
      id={id}
      htmlFor={Element === 'label' ? htmlFor : undefined}
      data-testid={testID}
      style={clampStyle}
      className={
        cn(variant && TEXT_VARIANT[variant], tone && TEXT_TONE[tone], clamp, className) || undefined
      }
    >
      {children}
    </Element>
  );
}
