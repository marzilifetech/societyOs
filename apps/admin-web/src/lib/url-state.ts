'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useCallback } from 'react';

/**
 * A list page's filter, kept in the URL rather than in component state, so a
 * reload, a bookmark, a link sent to a colleague or Back from a detail page
 * shows the view the admin left. The default view keeps a plain URL.
 */

type Params = { get(key: string): string | null } | null;

/**
 * `key`'s value when it is one the page offers, else `fallback`. A URL is
 * user input: an unchecked value would go straight into an API query.
 */
export function readParam<T extends string>(
  params: Params,
  key: string,
  fallback: T,
  allowed: readonly T[],
): T {
  const raw = params?.get(key);
  return raw && (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback;
}

/**
 * The query string (with its `?`, or empty) with `key` set to `value` —
 * removed when `value` is the default — and every other parameter kept.
 */
export function withParam(search: string, key: string, value: string, fallback: string): string {
  const next = new URLSearchParams(search);
  if (value === fallback) next.delete(key);
  else next.set(key, value);
  const qs = next.toString();
  return qs ? `?${qs}` : '';
}

/**
 * `useState` for a filter that lives in the URL. Changing it replaces the
 * history entry: a filter click is not a page to go Back to.
 *
 * `history.replaceState`, not `router.replace`: the authed segment renders
 * dynamically, so a router navigation is a server round-trip and the chip
 * would not change until it returned. Next.js syncs `useSearchParams` with
 * the native History API, so this updates at once and fetches nothing.
 */
export function useUrlState<T extends string>(
  key: string,
  fallback: T,
  allowed: readonly T[],
): [T, (next: T) => void] {
  const params = useSearchParams();
  const pathname = usePathname();
  const value = readParam(params, key, fallback, allowed);

  // The live query string, not the rendered one: two filters set in the same
  // handler would otherwise each start from the old URL and the second would
  // undo the first.
  const set = useCallback(
    (next: T) => {
      const search = withParam(window.location.search, key, next, fallback);
      window.history.replaceState(null, '', `${pathname}${search}`);
    },
    [pathname, key, fallback],
  );
  return [value, set];
}
