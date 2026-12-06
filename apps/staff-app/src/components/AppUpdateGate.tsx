import Constants from 'expo-constants';
import type { ReactNode } from 'react';

import { AppUpdateGate as SharedAppUpdateGate } from '@marzi/ui-native';

import { useAppUpdate } from '../hooks/useAppUpdate';

/** The name the update screen uses: "Update Marzi Staff App now". */
const APP_NAME = Constants.expoConfig?.name ?? 'Marzi Staff';

/**
 * The update gate around the whole navigator: the shared ui-native gate, fed
 * by this app's update policy — the same gate the resident app uses.
 *
 *   unknown / none → the app alone (a failed policy fetch must never block)
 *   flexible       → the app, with a dismissible "new version" strip above it
 *   immediate      → a full-screen "Please update the app" INSTEAD of the app
 *
 * It replaces this app's own blocker ("Update Required", fixed colours, a
 * store link that failed silently): the shared one says what to do by hand
 * when the store cannot be opened.
 */
export function AppUpdateGate({ children }: { children: ReactNode }) {
  const policy = useAppUpdate('staff');
  return (
    <SharedAppUpdateGate policy={policy} appName={APP_NAME}>
      {children}
    </SharedAppUpdateGate>
  );
}
