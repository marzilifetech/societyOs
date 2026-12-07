'use client';

import * as Sentry from '@sentry/nextjs';
import { useEffect } from 'react';

import '@marzi/tokens/css';
import './globals.css';

import { ErrorScreen } from '@/components/ui/ErrorScreen';

/**
 * Replaces the root layout when it is what crashed, so it brings its own
 * <html>, and the token and Tailwind CSS the layout would have loaded.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body>
        <ErrorScreen error={error} onRetry={reset} />
      </body>
    </html>
  );
}
