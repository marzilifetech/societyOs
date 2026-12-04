'use client';

import * as RadixPopover from '@radix-ui/react-popover';
import { useId, type ReactElement, type ReactNode } from 'react';

export type PopoverProps = {
  /** The element that opens it — usually a Button. It is told it opens a dialog. */
  trigger: ReactElement;
  /** Names the popover for screen readers, and heads it. */
  title?: string;
  children: ReactNode;
  side?: 'top' | 'right' | 'bottom' | 'left';
  align?: 'start' | 'center' | 'end';
  testID?: string;
};

/**
 * A small panel attached to its trigger (filters, a quick form). It never
 * holds anything a reader must not miss — that is a Dialog. Escape or a click
 * outside closes it, and focus returns to the trigger.
 */
export function Popover({
  trigger,
  title,
  children,
  side = 'bottom',
  align = 'start',
  testID,
}: PopoverProps) {
  const titleId = useId();
  return (
    <RadixPopover.Root>
      <RadixPopover.Trigger asChild>{trigger}</RadixPopover.Trigger>
      <RadixPopover.Portal>
        <RadixPopover.Content
          side={side}
          align={align}
          sideOffset={8}
          collisionPadding={16}
          aria-labelledby={title ? titleId : undefined}
          data-testid={testID}
          className="z-50 w-72 rounded-card border border-popover-border bg-popover p-4 text-popover-foreground shadow-card-raised focus:outline-none"
        >
          {title ? (
            <p id={titleId} className="mb-2 text-bodyStrong">
              {title}
            </p>
          ) : null}
          {children}
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}
