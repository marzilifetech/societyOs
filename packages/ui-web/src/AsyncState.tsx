import {
  STATE_COPY,
  type AsyncState as AsyncStateName,
  type AsyncStateProps,
} from '@marzi/ui-core';

import { Banner } from './Banner';
import { EmptyState, type EmptyStateWebProps } from './EmptyState';
import { ErrorState } from './ErrorState';
import { SpinnerGlyph } from './Spinner';
import { Text } from './Text';

/** What the status region says in each state. Ready and refreshing say nothing. */
function announcement(state: AsyncStateName, emptyTitle: string): string {
  switch (state) {
    case 'loading':
      return STATE_COPY.loading;
    case 'error':
      return STATE_COPY.error.title;
    case 'offline':
      return STATE_COPY.offline.title;
    case 'empty':
      return emptyTitle;
    case 'stale':
      return STATE_COPY.stale;
    default:
      return '';
  }
}

/**
 * Renders the right thing for a data-backed screen's state (resolve it with
 * ui-core's `resolveAsyncState`). A failed load is never an empty list, and a
 * failed refresh keeps the last good data on screen.
 *
 * Every change is announced from ONE status region that stays in the page —
 * a freshly inserted region is not reliably read — and that region sits
 * OUTSIDE the `aria-busy` content, which a screen reader may ignore while it
 * is busy.
 */
export function AsyncState({
  state,
  children,
  loading,
  empty,
  onRetry,
  testID,
  className,
}: Omit<AsyncStateProps, 'empty'> & { empty: EmptyStateWebProps }) {
  let body;
  switch (state) {
    case 'loading':
      body = loading ?? (
        <div aria-hidden="true" className="flex flex-col items-center gap-2 py-8 text-primary-ink">
          <SpinnerGlyph />
          <Text as="span" variant="caption" tone="muted">
            {STATE_COPY.loading}
          </Text>
        </div>
      );
      break;
    case 'error':
      body = <ErrorState onRetry={onRetry} />;
      break;
    case 'offline':
      body = <ErrorState offline onRetry={onRetry} />;
      break;
    case 'empty':
      body = <EmptyState {...empty} />;
      break;
    case 'stale':
      body = (
        <div className="flex flex-col gap-4">
          <Banner
            tone="warning"
            title={STATE_COPY.stale}
            announce={false}
            action={onRetry ? { label: STATE_COPY.retry, onPress: onRetry } : undefined}
          />
          {children}
        </div>
      );
      break;
    default:
      body = children;
  }

  return (
    <>
      <p role="status" className="sr-only">
        {announcement(state, empty.title)}
      </p>
      <div
        data-testid={testID}
        aria-busy={state === 'loading' || state === 'refreshing' || undefined}
        className={className}
      >
        {body}
      </div>
    </>
  );
}
