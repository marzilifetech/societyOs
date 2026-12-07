'use client';

import { CloudOff } from 'lucide-react';
import { useSyncExternalStore } from 'react';

import type { OfflineBannerProps } from '@marzi/ui-core';

import { cn } from './cn';
import { Text } from './Text';

function subscribe(onChange: () => void) {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

/**
 * Whether the browser has a connection, following its `online`/`offline`
 * events. A server render counts as online, so no strip is sent to everyone
 * and then taken away.
 */
export function useOnlineStatus(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
}

/**
 * "No internet connection" across the top of the page while the browser is
 * offline. Stateless, like the native strip: the app shows it when
 * `useOnlineStatus()` is false, and places it (`className`).
 *
 * The warning tone, with words and an icon, so colour is never the only
 * signal; a polite status message, so a screen reader hears the change.
 */
export function OfflineBanner({ testID = 'network-banner', className }: OfflineBannerProps) {
  return (
    <div
      role="status"
      data-testid={testID}
      className={cn(
        'flex items-center justify-center gap-2 border-b border-tone-warning-border bg-tone-warning px-4 py-3 text-center text-tone-warning-ink',
        className,
      )}
    >
      <CloudOff aria-hidden="true" className="size-5 shrink-0" />
      <Text variant="label">No internet connection — please check your connection</Text>
    </div>
  );
}
