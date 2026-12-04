'use client';

import * as RadixTooltip from '@radix-ui/react-tooltip';
import type { ReactElement } from 'react';

export type TooltipProps = {
  /** A short explanation. Never the only place this information lives. */
  content: string;
  /** The element it explains; it is described by the tooltip. */
  children: ReactElement;
  side?: 'top' | 'right' | 'bottom' | 'left';
  testID?: string;
};

/**
 * A hint on hover AND on keyboard focus, which describes its trigger.
 * Supplementary only: touch screens — the /care portal, many admins' phones —
 * never hover, so anything a reader needs belongs in visible text.
 */
export function Tooltip({ content, children, side = 'top', testID }: TooltipProps) {
  return (
    <RadixTooltip.Provider delayDuration={300}>
      <RadixTooltip.Root>
        <RadixTooltip.Trigger asChild>{children}</RadixTooltip.Trigger>
        <RadixTooltip.Portal>
          <RadixTooltip.Content
            side={side}
            sideOffset={6}
            collisionPadding={16}
            data-testid={testID}
            className="z-50 max-w-xs rounded-control bg-foreground px-3 py-2 text-caption text-background shadow-card-raised"
          >
            {content}
          </RadixTooltip.Content>
        </RadixTooltip.Portal>
      </RadixTooltip.Root>
    </RadixTooltip.Provider>
  );
}
