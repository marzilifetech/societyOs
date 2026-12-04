'use client';

import { useEffect, useState } from 'react';

/**
 * The resident app hosts the Care portal in a WebView (resident-app
 * `app/plus.tsx`). This is the portal's side of that bridge: it lets the Care
 * home screen offer a way back to the app, which a plain web page has no
 * history entry for.
 *
 * Keep `CARE_CLOSE_MESSAGE` in step with `CARE_CLOSE_MESSAGE` in resident-app
 * `src/lib/care-portal.ts`.
 */
export const CARE_CLOSE_MESSAGE = 'marzi-care:close';

type NativeBridge = { postMessage: (message: string) => void };

function nativeBridge(): NativeBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as Window & { ReactNativeWebView?: NativeBridge }).ReactNativeWebView;
}

/**
 * True when the portal is running inside the resident app. Read after mount,
 * because the server render cannot know, and an app build without the bridge
 * (or a desktop browser) gets `false` and no button it cannot honour.
 */
export function useInResidentApp(): boolean {
  const [inApp, setInApp] = useState(false);
  useEffect(() => setInApp(Boolean(nativeBridge())), []);
  return inApp;
}

/** Asks the resident app to close the portal and return to its own screens. */
export function returnToResidentApp(): void {
  nativeBridge()?.postMessage(JSON.stringify({ type: CARE_CLOSE_MESSAGE }));
}
