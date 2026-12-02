/**
 * Known isolation gaps found by the generated suites. Two distinct defect classes, kept
 * separate because they need different fixes.
 *
 * These lists exist so the generated suites fail on a NEW regression while already-shipped
 * gaps are recorded rather than silently tolerated. Each entry is pinned by a
 * characterisation test in test/generated/society-exposure.e2e-spec.ts.
 *
 * BOTH LISTS MUST ONLY EVER SHRINK. Adding an entry needs the same review as shipping the bug.
 */
export interface Gap {
  route: string;
  impact: string;
}

/** Cross-tenant: an authenticated caller reads another society's row. */
export const KNOWN_TENANCY_GAPS: Gap[] = [
  {
    route: 'GET /v1/societies/:id',
    impact:
      "Returns any society's full record by id. The handler has no @UseGuards and passes the " +
      'caller-supplied id straight to findOne(), and `Society` sits in the tenant extension’s ' +
      'CROSS_TENANT_MODELS allow-list ("IS the tenant"), so Prisma never scopes it either. ' +
      'Nothing stands between a caller and any society row.',
  },
];

/**
 * Missing authentication: reachable with no Authorization header at all.
 * Distinct from the above — these need a JwtAuthGuard, not tenant scoping.
 */
export const KNOWN_UNAUTHENTICATED_ROUTES: Gap[] = [
  { route: 'GET /v1/societies', impact: 'Enumerates every society on the platform.' },
  { route: 'GET /v1/societies/:id', impact: 'Any society record. Also a cross-tenant leak above.' },
  {
    route: 'GET /v1/societies/:id/flats',
    impact:
      'Flat inventory. Cross-tenant scoping here does hold (verified), so the defect is the ' +
      'missing guard rather than the scope.',
  },
];

export const isKnownGap = (method: string, path: string): Gap | undefined =>
  KNOWN_TENANCY_GAPS.find((g) => g.route === `${method} ${path}`);
