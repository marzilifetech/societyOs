import { Leaf } from 'lucide-react';
import type { ReactNode } from 'react';

import type { EmptyStateProps } from '@marzi/ui-core';

import { Button } from './Button';
import { cn } from './cn';
import { Text } from './Text';

export type EmptyStateWebProps = EmptyStateProps & {
  /**
   * One row, a small icon, no extra height: for a section of a dense page,
   * such as a dashboard, where a full empty state in every section would make
   * the page mostly blank. A whole page that is empty keeps the full one.
   */
  compact?: boolean;
};

/** Nothing here yet — and what to do about it. Offer the next step whenever there is one. */
export function EmptyState({
  title,
  body,
  icon,
  action,
  compact = false,
  testID,
  className,
}: EmptyStateWebProps) {
  // The contract types the glyph as `unknown` (an Ionicons name on native); on the web it is a node.
  const glyph = (icon as ReactNode) ?? <Leaf />;
  if (compact) {
    return (
      <div
        data-testid={testID}
        className={cn(
          'flex flex-row flex-wrap items-center gap-3 rounded-control bg-band-subtle px-4 py-3 text-foreground',
          className,
        )}
      >
        <span
          aria-hidden="true"
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-band text-primary-ink [&_svg]:size-5"
        >
          {glyph}
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <Text variant="label">{title}</Text>
          {body ? (
            <Text variant="caption" tone="muted">
              {body}
            </Text>
          ) : null}
        </div>
        {action ? (
          <Button tone="outline" size="sm" onPress={action.onPress}>
            {action.label}
          </Button>
        ) : null}
      </div>
    );
  }
  return (
    <div
      data-testid={testID}
      className={cn('flex flex-col items-center gap-3 py-8 text-center text-foreground', className)}
    >
      <span
        aria-hidden="true"
        className="inline-flex size-16 items-center justify-center rounded-full bg-band text-primary-ink [&_svg]:size-7"
      >
        {glyph}
      </span>
      <Text variant="title3">{title}</Text>
      {body ? (
        <Text variant="body" tone="muted" className="max-w-prose">
          {body}
        </Text>
      ) : null}
      {action ? (
        <Button tone="outline" onPress={action.onPress}>
          {action.label}
        </Button>
      ) : null}
    </div>
  );
}
