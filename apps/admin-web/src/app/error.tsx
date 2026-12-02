'use client';

import * as Sentry from '@sentry/nextjs';
import { useEffect } from 'react';

export default function ErrorPage({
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
    <div className="flex min-h-screen flex-col items-center justify-center bg-gray-50 px-6">
      <div className="mb-4 text-6xl">😕</div>
      <h1 className="mb-2 text-2xl font-bold text-gray-900">Something went wrong</h1>
      <p className="mb-6 max-w-md text-center text-gray-500">
        We&apos;ve been notified and are looking into it. You can try again or head back to the
        dashboard.
      </p>
      <pre className="mb-6 max-h-32 max-w-lg overflow-auto rounded bg-gray-100 p-3 text-xs text-gray-600">
        {error.message}
        {error.digest ? `\n\nDigest: ${error.digest}` : ''}
      </pre>
      <div className="flex gap-3">
        <button
          onClick={() => reset()}
          className="rounded-lg bg-blue-600 px-6 py-2 font-semibold text-white hover:bg-blue-700"
        >
          Try again
        </button>
        <a
          href="/dashboard"
          className="rounded-lg border border-gray-300 bg-white px-6 py-2 font-semibold text-gray-700"
        >
          Dashboard
        </a>
      </div>
    </div>
  );
}
