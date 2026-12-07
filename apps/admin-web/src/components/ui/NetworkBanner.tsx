'use client';

import { OfflineBanner, useOnlineStatus } from '@marzi/ui-web';

/**
 * The offline strip, mounted once in the root layout so every page — the
 * console, sign-in and /care — has it. Fixed over the top bar while offline,
 * as before; nothing at all while online.
 */
export function NetworkBanner() {
  const online = useOnlineStatus();
  if (online) return null;
  return <OfflineBanner className="fixed inset-x-0 top-0 z-50" />;
}
