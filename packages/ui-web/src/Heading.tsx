import type { HeadingProps as ContractHeadingProps } from '@marzi/ui-core';

import { cn } from './cn';

const LEVEL = {
  1: 'text-title-1',
  2: 'text-title-2',
  3: 'text-title-3',
} as const;

export type HeadingProps = ContractHeadingProps & {
  /** For `aria-labelledby` on the section it heads. */
  id?: string;
};

/**
 * A heading at its level, sized by the matching title role. `underline` draws
 * the website's maroon accent bar under a section title, as decoration only:
 * the heading's name is its text.
 */
export function Heading({
  children,
  level,
  underline = false,
  id,
  testID,
  className,
}: HeadingProps) {
  const Element = `h${level}` as const;
  return (
    <Element
      id={id}
      data-testid={testID}
      className={cn(LEVEL[level], 'text-foreground', className)}
    >
      {children}
      {underline ? (
        <span
          aria-hidden="true"
          data-testid={testID ? `${testID}-underline` : undefined}
          className="mt-1.5 block h-1 w-12 rounded-pill bg-primary"
        />
      ) : null}
    </Element>
  );
}
