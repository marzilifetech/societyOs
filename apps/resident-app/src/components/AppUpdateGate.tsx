import type { ReactNode } from 'react';

import { AppUpdateGate as SharedAppUpdateGate } from '@marzi/ui-native';

import { useAppUpdate } from '../hooks/useAppUpdate';
import { APP_NAME } from '../lib/app-version';

/**
 * The update gate around the whole navigator: the shared ui-native gate, fed
 * by this app's update policy.
 *
 *   unknown / none → the app alone (a failed policy fetch must never block)
 *   flexible       → the app, with a dismissible "new version" banner above it
 *   immediate      → a full-screen "Please update the app" INSTEAD of the app,
 *                    even before sign-in
 *
 * Mount once in app/_layout.tsx, wrapping the Stack.
 */
export function AppUpdateGate({ children }: { children: ReactNode }) {
  const policy = useAppUpdate('resident');
  return (
    <SharedAppUpdateGate policy={policy} appName={APP_NAME}>
      {children}
    </SharedAppUpdateGate>
  );
}
