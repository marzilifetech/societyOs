/**
 * Release builds ask Apple for PRODUCTION push tokens.
 *
 * app.config.ts derives the iOS `aps-environment` entitlement from
 * APP_VARIANT and defaults to `development`. The production EAS profile never
 * set it, so a store build could carry sandbox tokens that the production
 * APNs gateway rejects. The backend now tries both environments, but the
 * build should still be right.
 */

import { readFileSync } from 'fs';
import { join } from 'path';

const eas = JSON.parse(readFileSync(join(__dirname, '..', 'eas.json'), 'utf8')) as {
  build: Record<string, { env?: Record<string, string> }>;
};

function entitlementsFor(variant: string | undefined): Record<string, unknown> {
  const previous = process.env.APP_VARIANT;
  if (variant === undefined) delete process.env.APP_VARIANT;
  else process.env.APP_VARIANT = variant;
  try {
    const configFn = require('../app.config').default as (ctx: { config: object }) => {
      ios?: { entitlements?: Record<string, unknown> };
    };
    return configFn({ config: { ios: {} } }).ios?.entitlements ?? {};
  } finally {
    if (previous === undefined) delete process.env.APP_VARIANT;
    else process.env.APP_VARIANT = previous;
  }
}

describe('release configuration', () => {
  it('sets APP_VARIANT=production in the production EAS profile', () => {
    expect(eas.build.production.env?.APP_VARIANT).toBe('production');
  });

  it('maps APP_VARIANT=production to the production APNs environment', () => {
    expect(entitlementsFor('production')['aps-environment']).toBe('production');
    expect(entitlementsFor(undefined)['aps-environment']).toBe('development');
  });
});
