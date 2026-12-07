/** What the crash screens (app/error.tsx, app/global-error.tsx) may show. */

/**
 * The Sentry digest always — it is what support looks the report up by. The
 * message only while developing: in production it can carry a query, an id
 * or a stack line, and the person reading it can do nothing with it.
 */
export function errorDetails(
  error: Error & { digest?: string },
  env: string | undefined,
): { reference?: string; technical?: string } {
  return {
    ...(error.digest ? { reference: error.digest } : {}),
    ...(env !== 'production' && error.message ? { technical: error.message } : {}),
  };
}
