import * as SplashScreen from 'expo-splash-screen';
import type { ReactNode } from 'react';

import { ErrorBoundary as SharedErrorBoundary } from '@marzi/ui-native';

import { Sentry } from '../lib/sentry';

function onError(error: Error, componentStack: string | undefined) {
  // The root layout may crash before its own effect hides the native splash,
  // which would leave the splash covering this screen.
  SplashScreen.hideAsync().catch((err: unknown) => {
    if (__DEV__) console.warn('[ErrorBoundary] hideAsync', err);
  });
  Sentry.captureException(error, { extra: { componentStack: componentStack ?? '' } });
}

function onReport(error: Error) {
  Sentry.captureException(error, { tags: { source: 'user-report' } });
}

/**
 * The resident app's crash screen: the shared ErrorBoundary, reporting to
 * Sentry. A throw from Sentry is contained by the shared component, so the
 * crash screen itself never fails.
 */
export function ErrorBoundary({ children }: { children: ReactNode }) {
  return (
    <SharedErrorBoundary onError={onError} onReport={onReport}>
      {children}
    </SharedErrorBoundary>
  );
}
