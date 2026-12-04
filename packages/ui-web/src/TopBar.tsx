import type { ReactNode } from 'react';

import { cn } from './cn';

export type TopBarProps = {
  /** What the whole console is showing — the active society. */
  children?: ReactNode;
  /** Actions at the far end: help, notifications. */
  end?: ReactNode;
  testID?: string;
  className?: string;
};

/** The strip across the top of every console page. AppShell adds the Menu button beside it. */
export function TopBar({ children, end, testID, className }: TopBarProps) {
  return (
    <div
      data-testid={testID}
      className={cn('flex min-h-16 min-w-0 flex-1 items-center justify-between gap-3', className)}
    >
      <div className="flex min-w-0 items-center gap-2 text-bodyStrong text-foreground">
        {children}
      </div>
      {end ? <div className="flex shrink-0 items-center gap-2">{end}</div> : null}
    </div>
  );
}
