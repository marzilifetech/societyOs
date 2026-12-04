/**
 * What state a data-backed screen is in — decided once, here.
 *
 * Each screen used to decide for itself, and many treated a failed load as an
 * empty list (AUDIT-2026-10 R-45): a resident saw "No visitors" when the truth
 * was "we could not load your visitors". The rules:
 *
 *   loading     nothing has arrived yet
 *   offline     nothing arrived and the device has no connection
 *   error       nothing arrived and the request failed
 *   stale       a refresh failed but earlier data is still on screen —
 *               keep showing it, with a quiet "couldn't refresh" banner
 *   refreshing  data is on screen and a refresh is in flight — never blank it
 *   empty       loaded successfully, and there is genuinely nothing
 *   ready       loaded, with content
 */

export type AsyncState =
  | 'loading'
  | 'refreshing'
  | 'error'
  | 'offline'
  | 'empty'
  | 'stale'
  | 'ready';

/** The subset of a react-query result this needs; any query library can supply it. */
export type QueryLike = {
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  data: unknown;
};

export function resolveAsyncState(
  query: QueryLike,
  opts: { isOffline?: boolean; isEmpty?: (data: unknown) => boolean } = {},
): AsyncState {
  const hasData = query.data !== undefined && query.data !== null;
  if (!hasData) {
    if (query.isLoading) return 'loading';
    if (query.isError) return opts.isOffline ? 'offline' : 'error';
    return 'loading';
  }
  if (query.isError) return 'stale';
  if (query.isFetching) return 'refreshing';
  const isEmpty = opts.isEmpty ?? defaultIsEmpty;
  return isEmpty(query.data) ? 'empty' : 'ready';
}

function defaultIsEmpty(data: unknown): boolean {
  if (Array.isArray(data)) return data.length === 0;
  if (data && typeof data === 'object' && Array.isArray((data as { items?: unknown }).items)) {
    return (data as { items: unknown[] }).items.length === 0;
  }
  return false;
}
