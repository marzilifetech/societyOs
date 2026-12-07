'use client';

import { TriangleAlert } from 'lucide-react';

import { Button, Heading, Text, buttonClasses } from '@marzi/ui-web';

import { errorDetails } from '@/lib/error-screen';

/** The whole-screen crash state, for app/error.tsx and app/global-error.tsx. */
export function ErrorScreen({
  error,
  onRetry,
}: {
  error: Error & { digest?: string };
  onRetry: () => void;
}) {
  const { reference, technical } = errorDetails(error, process.env.NODE_ENV);
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
      <div className="flex max-w-lg flex-col items-start gap-4">
        <TriangleAlert aria-hidden="true" className="size-10 text-tone-warning-ink" />
        <Heading level={1}>Something went wrong</Heading>
        <Text tone="muted">
          This page stopped working. We have been told about it. Try again, or go back to the
          dashboard — nothing you saved is lost.
        </Text>
        {reference ? (
          <Text variant="caption" tone="muted">
            If you contact support, quote this reference: <strong>{reference}</strong>
          </Text>
        ) : null}
        {technical ? (
          <pre className="max-h-40 w-full overflow-auto whitespace-pre-wrap rounded-control bg-muted p-3 font-mono text-caption">
            {technical}
          </pre>
        ) : null}
        <div className="flex flex-wrap gap-3">
          <Button onPress={onRetry}>Try again</Button>
          {/* A full load, not a client navigation: the app may be what broke. */}
          <a href="/dashboard" className={buttonClasses({ tone: 'outline' })}>
            Go to the dashboard
          </a>
        </div>
      </div>
    </main>
  );
}
