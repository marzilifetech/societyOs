/**
 * The matched route's template — `/v1/notices/:id`, not `/v1/notices/3f2c…` —
 * so request logs group by endpoint. Express sets `req.route` once a route
 * matches (Nest registers each route with its full versioned path). Before a
 * match, or for a request answered without one (404s, middleware), it is
 * undefined and the log carries no route.
 */
export function routeTemplate(req: {
  baseUrl?: string;
  route?: { path?: unknown };
}): string | undefined {
  const path = req.route?.path;
  if (typeof path !== 'string') return undefined;
  return `${req.baseUrl ?? ''}${path}`;
}
