import type { ReactNode } from 'react';

import { cn } from './cn';
import { Heading } from './Heading';
import { Text } from './Text';

export type PageHeaderProps = {
  /** The page's one h1. */
  title: string;
  description?: string;
  /** The page's actions; the primary one first. */
  actions?: ReactNode;
  /** A way back (a TextLink with a chevron) — depth beyond the top level always shows one. */
  back?: ReactNode;
  testID?: string;
  className?: string;
};

/** The top of a page: where you are, what it is for, and what you can do here. */
export function PageHeader({
  title,
  description,
  actions,
  back,
  testID,
  className,
}: PageHeaderProps) {
  return (
    <header data-testid={testID} className={cn('flex flex-col gap-4', className)}>
      {back}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <Heading level={1}>{title}</Heading>
          {description ? (
            <Text variant="body" tone="muted">
              {description}
            </Text>
          ) : null}
        </div>
        {actions ? <div className="flex flex-wrap gap-3">{actions}</div> : null}
      </div>
    </header>
  );
}
