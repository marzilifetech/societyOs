'use client';

import * as RadixDialog from '@radix-ui/react-dialog';
import { Menu, X } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';

import { cn } from './cn';
import { IconButton } from './IconButton';

export type AppShellProps = {
  /** The navigation — a SidebarNav. Inline on a wide screen, a drawer on a narrow one. */
  sidebar: ReactNode;
  /** The top strip's content — a TopBar. */
  topBar?: ReactNode;
  children: ReactNode;
  menuLabel?: string;
  skipLabel?: string;
  /**
   * `none` leaves the content's spacing to the page — for a console whose
   * pages already pad themselves, so the two do not add up.
   */
  contentPadding?: 'default' | 'none';
  testID?: string;
};

/**
 * The console's frame. A "Skip to content" link comes first, for a keyboard
 * user who does not want to tab through forty navigation links on every page.
 * The content is the page's `main`. On a narrow screen the navigation is one
 * Menu button away, in a drawer with a visible close that returns focus.
 */
export function AppShell({
  sidebar,
  topBar,
  children,
  menuLabel = 'Menu',
  skipLabel = 'Skip to content',
  contentPadding = 'default',
  testID,
}: AppShellProps) {
  const mainId = useId();
  const [navOpen, setNavOpen] = useState(false);

  return (
    <div data-testid={testID} className="flex min-h-screen bg-background text-foreground">
      <a
        href={`#${mainId}`}
        className={cn(
          'sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50',
          'focus:rounded-pill focus:bg-primary focus:px-6 focus:py-3 focus:text-label focus:text-primary-foreground',
        )}
      >
        {skipLabel}
      </a>

      <div className="sticky top-0 hidden h-screen border-r border-border lg:flex">{sidebar}</div>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-20 flex items-center gap-2 border-b border-border bg-card px-4">
          <RadixDialog.Root open={navOpen} onOpenChange={setNavOpen}>
            <RadixDialog.Trigger asChild>
              <IconButton
                icon={<Menu />}
                accessibilityLabel={menuLabel}
                onPress={() => undefined}
                className="lg:hidden"
              />
            </RadixDialog.Trigger>
            <RadixDialog.Portal>
              <RadixDialog.Overlay className="fixed inset-0 z-50 bg-scrim/50">
                <RadixDialog.Content
                  aria-describedby={undefined}
                  className="fixed inset-y-0 left-0 flex w-72 max-w-full flex-col bg-card shadow-sheet focus:outline-none"
                >
                  <div className="flex items-center justify-between px-3 pt-3">
                    <RadixDialog.Title className="px-3 text-title-3 text-foreground">
                      {menuLabel}
                    </RadixDialog.Title>
                    <IconButton
                      icon={<X />}
                      accessibilityLabel="Close"
                      onPress={() => setNavOpen(false)}
                    />
                  </div>
                  {/* Choosing a link navigates; the drawer must not stay over the page it opened. */}
                  <div
                    className="min-h-0 flex-1 [&>*]:w-full"
                    onClickCapture={(e) => {
                      if ((e.target as HTMLElement).closest('a[href]')) setNavOpen(false);
                    }}
                  >
                    {sidebar}
                  </div>
                </RadixDialog.Content>
              </RadixDialog.Overlay>
            </RadixDialog.Portal>
          </RadixDialog.Root>
          {topBar}
        </div>

        <main
          id={mainId}
          tabIndex={-1}
          className={cn(
            'min-w-0 flex-1 focus:outline-none',
            contentPadding === 'default' && 'px-4 py-6 sm:px-8 sm:py-8',
          )}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
