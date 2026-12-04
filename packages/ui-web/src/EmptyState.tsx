import { Leaf } from 'lucide-react';
import type { ReactNode } from 'react';

import type { EmptyStateProps } from '@marzi/ui-core';

import { Button } from './Button';
import { cn } from './cn';
import { Text } from './Text';

/** Nothing here yet — and what to do about it. Offer the next step whenever there is one. */
export function EmptyState({ title, body, icon, action, testID, className }: EmptyStateProps) {
  return (
    <div
      data-testid={testID}
      className={cn('flex flex-col items-center gap-3 py-8 text-center text-foreground', className)}
    >
      <span
        aria-hidden="true"
        className="inline-flex size-16 items-center justify-center rounded-full bg-band text-primary-ink [&_svg]:size-7"
      >
        {/* The contract types the glyph as `unknown` (an Ionicons name on native); on the web it is a node. */}
        {(icon as ReactNode) ?? <Leaf />}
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
