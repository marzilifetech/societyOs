'use client';

import * as RadixDialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ReactNode, RefObject } from 'react';

import { cn } from './cn';
import { IconButton } from './IconButton';

const SIZE = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
} as const;

export type DialogSize = keyof typeof SIZE;

export type DialogShellProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  /** The actions: primary first in the markup (stacked on top on a phone, right on a desktop). */
  footer?: ReactNode;
  closeLabel?: string;
  /** A centred card, or a sheet from the bottom of the screen. */
  placement: 'center' | 'bottom';
  size?: DialogSize;
  /**
   * A confirmation: role alertdialog, no corner close (its buttons are the
   * way out) and NOT dismissed by a click outside — a stray tap must not
   * answer the question.
   */
  alert?: boolean;
  /** Focus this when it opens instead of the first control (the safe choice). */
  initialFocus?: RefObject<HTMLElement | null>;
  testID?: string;
};

/**
 * Every modal surface: Radix moves focus in and traps it, returns it on close,
 * closes on Escape, locks the page's scroll and hides the page from screen
 * readers. The page behind is dimmed with the scrim. The content scrolls
 * inside the screen, so a long form at a large text size never runs off it.
 */
export function DialogShell({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  closeLabel = 'Close',
  placement,
  size = 'md',
  alert = false,
  initialFocus,
  testID,
}: DialogShellProps) {
  return (
    <RadixDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <RadixDialog.Portal>
        <RadixDialog.Overlay
          className={cn(
            'fixed inset-0 z-50 flex overflow-y-auto bg-scrim/50',
            placement === 'center'
              ? 'items-center justify-center p-4'
              : 'items-end justify-center pt-16',
          )}
        >
          <RadixDialog.Content
            // Radix's own role is `dialog`; a role prop of `undefined` would erase it.
            {...(alert ? { role: 'alertdialog' } : null)}
            // Radix wires the description itself; without one it wants this said.
            {...(description ? null : { 'aria-describedby': undefined })}
            onInteractOutside={alert ? (e) => e.preventDefault() : undefined}
            onOpenAutoFocus={
              initialFocus
                ? (e) => {
                    e.preventDefault();
                    initialFocus.current?.focus();
                  }
                : undefined
            }
            data-testid={testID}
            className={cn(
              'relative flex max-h-full w-full flex-col bg-popover text-popover-foreground shadow-card-raised focus:outline-none',
              placement === 'center'
                ? cn('rounded-panel border border-popover-border', SIZE[size])
                : 'max-w-lg rounded-t-sheet',
            )}
          >
            <div className="flex items-start gap-3 px-6 pt-6">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <RadixDialog.Title className="text-title-3 text-foreground">
                  {title}
                </RadixDialog.Title>
                {description ? (
                  <RadixDialog.Description className="text-body text-muted-foreground">
                    {description}
                  </RadixDialog.Description>
                ) : null}
              </div>
              {alert ? null : (
                <IconButton
                  icon={<X />}
                  accessibilityLabel={closeLabel}
                  onPress={onClose}
                  className="-m-2"
                />
              )}
            </div>
            {children ? (
              <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-4">{children}</div>
            ) : null}
            <div
              className={cn(
                'flex flex-col gap-3 p-6 sm:flex-row-reverse sm:justify-start',
                !footer && 'pt-0',
              )}
            >
              {footer}
            </div>
          </RadixDialog.Content>
        </RadixDialog.Overlay>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
